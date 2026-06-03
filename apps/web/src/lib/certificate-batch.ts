export type CertificateResult = "ACREDITADO" | "NO_ACREDITADO" | "PENDIENTE";

export interface CertificateBatchStudent {
  firstName: string;
  lastName: string;
  birthDate: string;
  curp: string;
  email: string;
  course: string;
  courseStartDate: string;
  courseEndDate: string;
  grade: string;
  result: CertificateResult;
  issueDate: string;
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

export const certificateCsvHeaders = [
  "nombres",
  "apellidos",
  "fechaNacimiento",
  "curp",
  "email",
  "curso",
  "fechaInicio",
  "fechaTermino",
  "calificacion",
  "resultado",
  "fechaEmision",
] as const;

const gradePattern = /^(?:100(?:\.0{1,2})?|(?:\d{1,2})(?:\.\d{1,2})?)$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const curpPattern = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;
const resultValues: CertificateResult[] = ["ACREDITADO", "NO_ACREDITADO", "PENDIENTE"];
const certificateCsvFieldOrder: Array<keyof CertificateBatchStudent> = [
  "firstName",
  "lastName",
  "birthDate",
  "curp",
  "email",
  "course",
  "courseStartDate",
  "courseEndDate",
  "grade",
  "result",
  "issueDate",
];

const headerAliases: Record<keyof CertificateBatchStudent, string[]> = {
  firstName: ["nombres", "nombre", "firstname", "firstnames", "studentfirstname"],
  lastName: ["apellidos", "apellido", "lastname", "lastnames", "studentlastname"],
  birthDate: ["fechanacimiento", "birthdate", "dateofbirth", "nacimiento"],
  curp: ["curp"],
  email: ["email", "correo", "correoelectronico"],
  course: ["curso", "course", "programa"],
  courseStartDate: ["fechainicio", "coursestartdate", "startdate", "inicio"],
  courseEndDate: ["fechatermino", "fechafin", "courseenddate", "enddate", "termino", "fin", "expiresat"],
  grade: ["calificacion", "grade"],
  result: ["resultado", "result"],
  issueDate: ["fechaemision", "issuedate", "emision"],
};

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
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
  if (!text) return { ok: false, message: "La calificación es obligatoria." };
  if (!gradePattern.test(text)) {
    return { ok: false, message: "La calificación debe ser un número entre 0 y 100 con máximo 2 decimales." };
  }

  const numeric = Number(text);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) {
    return { ok: false, message: "La calificación debe estar entre 0 y 100." };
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
  return result.ok ? result.grade : String(value ?? "Sin calificación").trim();
}

export function normalizeCertificateResult(value: unknown): CertificateResult {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_")
    .trim();
  if (resultValues.includes(normalized as CertificateResult)) return normalized as CertificateResult;
  throw new Error("El resultado debe ser ACREDITADO, NO_ACREDITADO o PENDIENTE.");
}

export function resultLabel(value: string | null | undefined): string {
  const normalized = String(value ?? "PENDIENTE");
  return {
    ACREDITADO: "Acreditado",
    NO_ACREDITADO: "No acreditado",
    PENDIENTE: "Pendiente",
  }[normalized] ?? normalized;
}

export function normalizeCurp(value: unknown): string {
  return String(value ?? "").trim().toUpperCase();
}

export function validateCurp(value: unknown): { ok: true; curp: string } | { ok: false; message: string } {
  const curp = normalizeCurp(value);
  if (!curp) return { ok: false, message: "La CURP es obligatoria." };
  if (!curpPattern.test(curp)) return { ok: false, message: "La CURP debe tener un formato válido de 18 caracteres." };
  return { ok: true, curp };
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function validateEmail(value: unknown): { ok: true; email: string } | { ok: false; message: string } {
  const email = normalizeEmail(value);
  if (!email) return { ok: false, message: "El correo electrónico es obligatorio." };
  if (!emailPattern.test(email)) return { ok: false, message: "El correo electrónico no tiene formato válido." };
  return { ok: true, email };
}

export function validateDateText(value: unknown, label: string): { ok: true; value: string } | { ok: false; message: string } {
  const text = String(value ?? "").trim();
  if (!text) return { ok: false, message: `${label} es obligatoria.` };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return { ok: false, message: `${label} debe usar formato YYYY-MM-DD.` };
  const date = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    return { ok: false, message: `${label} no es una fecha válida.` };
  }
  return { ok: true, value: text };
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

function validateStudent(row: number, raw: Record<keyof CertificateBatchStudent, string>, errors: CertificateBatchError[]): CertificateBatchStudent | null {
  const firstName = raw.firstName.trim();
  const lastName = raw.lastName.trim();
  const course = raw.course.trim();
  if (!firstName) errors.push({ row, message: "Falta nombre(s)." });
  if (!lastName) errors.push({ row, message: "Falta apellido(s)." });
  if (!course) errors.push({ row, message: "Falta curso." });

  const birthDate = validateDateText(raw.birthDate, "Fecha de nacimiento");
  if (!birthDate.ok) errors.push({ row, message: birthDate.message });
  const courseStartDate = validateDateText(raw.courseStartDate, "Fecha de inicio");
  if (!courseStartDate.ok) errors.push({ row, message: courseStartDate.message });
  const courseEndDate = validateDateText(raw.courseEndDate, "Fecha de término");
  if (!courseEndDate.ok) errors.push({ row, message: courseEndDate.message });
  const issueDate = validateDateText(raw.issueDate, "Fecha de emisión");
  if (!issueDate.ok) errors.push({ row, message: issueDate.message });

  if (courseStartDate.ok && courseEndDate.ok && courseEndDate.value < courseStartDate.value) {
    errors.push({ row, message: "La fecha de término debe ser posterior o igual a la fecha de inicio." });
  }

  const curp = validateCurp(raw.curp);
  if (!curp.ok) errors.push({ row, message: curp.message });
  const email = validateEmail(raw.email);
  if (!email.ok) errors.push({ row, message: email.message });
  const grade = validateGrade(raw.grade);
  if (!grade.ok) errors.push({ row, message: grade.message });

  let result: CertificateResult | null = null;
  try {
    result = normalizeCertificateResult(raw.result);
  } catch (error) {
    errors.push({ row, message: error instanceof Error ? error.message : "Resultado inválido." });
  }

  const valid =
    firstName &&
    lastName &&
    course &&
    birthDate.ok &&
    courseStartDate.ok &&
    courseEndDate.ok &&
    issueDate.ok &&
    courseEndDate.value >= courseStartDate.value &&
    curp.ok &&
    email.ok &&
    grade.ok &&
    result;

  if (!valid) return null;
  if (!result) return null;
  return {
    firstName,
    lastName,
    birthDate: birthDate.value,
    curp: curp.curp,
    email: email.email,
    course,
    courseStartDate: courseStartDate.value,
    courseEndDate: courseEndDate.value,
    grade: grade.grade,
    result,
    issueDate: issueDate.value,
  };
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
    if (fields.length !== 11) {
      errors.push({ row: index + 1, message: "Usa 11 columnas: nombres, apellidos, fechaNacimiento, CURP, email, curso, fechaInicio, fechaTermino, calificación, resultado, fechaEmision." });
      return;
    }

    const student = validateStudent(index + 1, {
      firstName: fields[0] ?? "",
      lastName: fields[1] ?? "",
      birthDate: fields[2] ?? "",
      curp: fields[3] ?? "",
      email: fields[4] ?? "",
      course: fields[5] ?? "",
      courseStartDate: fields[6] ?? "",
      courseEndDate: fields[7] ?? "",
      grade: fields[8] ?? "",
      result: fields[9] ?? "",
      issueDate: fields[10] ?? "",
    }, errors);
    if (student) students.push(student);
  });

  if (students.length === 0 && errors.length === 0) {
    errors.push({ row: 0, message: "Agrega al menos una persona con los 11 campos requeridos." });
  }

  return { students, errors };
}

export function parseCertificateCsv(text: string): CertificateBatchParseResult {
  const { records, errors } = parseCsvRecords(text);
  const students: CertificateBatchStudent[] = [];

  if (!text.trim()) {
    return { students, errors: [{ row: 0, message: "El archivo CSV está vacío." }] };
  }

  if (records.length === 0) return { students, errors };

  const headers = records[0].fields.map(normalizeHeader);
  const indexes = Object.entries(headerAliases).reduce((acc, [field, aliases]) => {
    acc[field as keyof CertificateBatchStudent] = headers.findIndex((header) => aliases.includes(header));
    return acc;
  }, {} as Record<keyof CertificateBatchStudent, number>);
  const recognizedHeaderCount = Object.values(indexes).filter((index) => index >= 0).length;
  const hasHeader = recognizedHeaderCount > 0;

  if (hasHeader) {
    for (const [field, index] of Object.entries(indexes)) {
      if (index < 0) {
        const labels: Record<string, string> = {
          firstName: "nombres",
          lastName: "apellidos",
          birthDate: "fechaNacimiento",
          curp: "curp",
          email: "email/correo",
          course: "curso",
          courseStartDate: "fechaInicio",
          courseEndDate: "fechaTermino",
          grade: "calificacion",
          result: "resultado",
          issueDate: "fechaEmision",
        };
        errors.push({ row: records[0].row, message: `Falta columna ${labels[field] ?? field}.` });
      }
    }
    if (Object.values(indexes).some((index) => index < 0)) return { students, errors };

    records.slice(1).forEach((record) => {
      const student = validateStudent(record.row, {
        firstName: record.fields[indexes.firstName] ?? "",
        lastName: record.fields[indexes.lastName] ?? "",
        birthDate: record.fields[indexes.birthDate] ?? "",
        curp: record.fields[indexes.curp] ?? "",
        email: record.fields[indexes.email] ?? "",
        course: record.fields[indexes.course] ?? "",
        courseStartDate: record.fields[indexes.courseStartDate] ?? "",
        courseEndDate: record.fields[indexes.courseEndDate] ?? "",
        grade: record.fields[indexes.grade] ?? "",
        result: record.fields[indexes.result] ?? "",
        issueDate: record.fields[indexes.issueDate] ?? "",
      }, errors);
      if (student) students.push(student);
    });
  } else {
    records.forEach((record) => {
      if (record.fields.length !== certificateCsvFieldOrder.length) {
        errors.push({ row: record.row, message: `Usa ${certificateCsvFieldOrder.length} columnas en el orden documentado o agrega la fila de encabezados.` });
        return;
      }
      const raw = certificateCsvFieldOrder.reduce((acc, field, index) => {
        acc[field] = record.fields[index] ?? "";
        return acc;
      }, {} as Record<keyof CertificateBatchStudent, string>);
      const student = validateStudent(record.row, raw, errors);
      if (student) students.push(student);
    });
  }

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
