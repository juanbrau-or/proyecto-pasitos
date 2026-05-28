export interface CertificateBatchStudent {
  studentName: string;
  grade: string;
}

export interface CertificateBatchError {
  row: number;
  message: string;
}

export interface CertificateBatchParseResult {
  students: CertificateBatchStudent[];
  errors: CertificateBatchError[];
}

export type GradeValue = string | number | { toString(): string } | null | undefined;

const gradePattern = /^(?:100(?:\.0{1,2})?|(?:\d{1,2})(?:\.\d{1,2})?)$/;

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]/g, "")
    .trim();
}

function normalizeGradeNumber(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, "");
}

export function validateGrade(value: GradeValue): { ok: true; grade: string } | { ok: false; message: string } {
  const text = String(value ?? "").trim();
  if (!text) return { ok: false, message: "La calificacion es obligatoria." };
  if (!gradePattern.test(text)) {
    return { ok: false, message: "La calificacion debe ser un numero entre 0 y 100 con maximo 2 decimales." };
  }

  const numeric = Number(text);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) {
    return { ok: false, message: "La calificacion debe estar entre 0 y 100." };
  }

  return { ok: true, grade: normalizeGradeNumber(numeric) };
}

export function normalizeGrade(value: GradeValue): string {
  const result = validateGrade(value);
  if (!result.ok) throw new Error(result.message);
  return result.grade;
}

export function formatGrade(value: GradeValue): string {
  const result = validateGrade(value);
  return result.ok ? result.grade : String(value ?? "Sin calificacion").trim();
}

function parseCsvRecords(text: string): { records: Array<{ row: number; fields: string[] }>; errors: CertificateBatchError[] } {
  const records: Array<{ row: number; fields: string[] }> = [];
  const errors: CertificateBatchError[] = [];
  let rowNumber = 1;
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };

  const pushRow = () => {
    pushField();
    records.push({ row: rowNumber, fields: row });
    row = [];
    rowNumber += 1;
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === "\"") {
        if (text[index + 1] === "\"") {
          field += "\"";
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === "\"") {
      if (field.trim().length === 0) {
        inQuotes = true;
      } else {
        field += char;
      }
      continue;
    }

    if (char === ",") {
      pushField();
      continue;
    }

    if (char === "\n") {
      pushRow();
      continue;
    }

    if (char === "\r") continue;

    field += char;
  }

  pushRow();

  if (inQuotes) {
    errors.push({ row: rowNumber, message: "El CSV tiene comillas sin cerrar." });
  }

  return {
    records: records.filter((record) => record.fields.some((entry) => entry.trim().length > 0)),
    errors,
  };
}

function parseStudentRow(row: number, studentName: string, gradeValue: string, errors: CertificateBatchError[]): CertificateBatchStudent | null {
  const cleanName = studentName.trim();
  if (!cleanName) {
    errors.push({ row, message: "Falta el nombre de la persona." });
    return null;
  }

  const grade = validateGrade(gradeValue);
  if (!grade.ok) {
    errors.push({ row, message: grade.message });
    return null;
  }

  return { studentName: cleanName, grade: grade.grade };
}

export function parseManualCertificateEntries(text: string): CertificateBatchParseResult {
  const errors: CertificateBatchError[] = [];
  const students: CertificateBatchStudent[] = [];
  const lines = text.split(/\r?\n/g);

  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const parsed = parseCsvRecords(line);
    if (parsed.errors.length > 0) {
      errors.push(...parsed.errors.map((error) => ({ row: index + 1, message: error.message })));
      return;
    }

    const fields = parsed.records[0]?.fields.map((field) => field.trim()) ?? [];
    if (fields.length !== 2) {
      errors.push({ row: index + 1, message: "Usa el formato Nombre, Calificacion." });
      return;
    }

    const student = parseStudentRow(index + 1, fields[0], fields[1], errors);
    if (student) students.push(student);
  });

  if (students.length === 0 && errors.length === 0) {
    errors.push({ row: 0, message: "Agrega al menos una persona con calificacion." });
  }

  return { students, errors };
}

export function parseCertificateCsv(text: string): CertificateBatchParseResult {
  const { records, errors } = parseCsvRecords(text);
  const students: CertificateBatchStudent[] = [];

  if (!text.trim()) {
    return { students, errors: [{ row: 0, message: "El archivo CSV esta vacio." }] };
  }

  if (records.length === 0) return { students, errors };

  const headers = records[0].fields.map(normalizeHeader);
  const nameIndex = headers.findIndex((header) => ["nombre", "studentname"].includes(header));
  const gradeIndex = headers.findIndex((header) => ["calificacion", "grade"].includes(header));

  if (nameIndex < 0) errors.push({ row: records[0].row, message: "Falta columna nombre o studentName." });
  if (gradeIndex < 0) errors.push({ row: records[0].row, message: "Falta columna calificacion o grade." });
  if (nameIndex < 0 || gradeIndex < 0) return { students, errors };

  records.slice(1).forEach((record) => {
    const student = parseStudentRow(record.row, record.fields[nameIndex] ?? "", record.fields[gradeIndex] ?? "", errors);
    if (student) students.push(student);
  });

  if (students.length === 0 && errors.length === 0) {
    errors.push({ row: 0, message: "El CSV no contiene estudiantes." });
  }

  return { students, errors };
}

export function summarizeBatchErrors(errors: CertificateBatchError[]): string {
  return errors
    .slice(0, 8)
    .map((error) => (error.row > 0 ? `Fila ${error.row}: ${error.message}` : error.message))
    .join(" ");
}
