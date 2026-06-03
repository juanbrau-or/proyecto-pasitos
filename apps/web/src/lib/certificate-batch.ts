export type CertificateResult = "ACREDITADO" | "NO_ACREDITADO" | "PENDIENTE";

export interface CertificateBatchStudent {
  row?: number;
  firstName: string;
  lastName: string;
  birthDate: string;
  curp: string;
  email: string;
  course: string;
  courseStartDate: string;
  expiresAt: string;
  grade: string;
  result: CertificateResult;
  observations: string;
}

export interface CertificateBatchError {
  row: number;
  message: string;
}

export interface CertificateBatchParseResult {
  students: CertificateBatchStudent[];
  errors: CertificateBatchError[];
  warnings: CertificateBatchError[];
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
  "fechaVencimiento",
  "calificacion",
  "resultado",
  "observaciones",
] as const;

const gradePattern = /^(?:100(?:\.0{1,2})?|(?:\d{1,2})(?:\.\d{1,2})?)$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const curpPattern = /^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HM][A-Z]{5}[A-Z0-9]\d$/;
const resultValues: CertificateResult[] = ["ACREDITADO", "NO_ACREDITADO", "PENDIENTE"];
const earliestBirthDate = "1900-01-01";

const certificateCsvFieldOrder: Array<keyof CertificateBatchStudent> = [
  "firstName",
  "lastName",
  "birthDate",
  "curp",
  "email",
  "course",
  "courseStartDate",
  "expiresAt",
  "grade",
  "result",
  "observations",
];

const requiredCsvFields: Array<keyof CertificateBatchStudent> = [
  "firstName",
  "lastName",
  "birthDate",
  "curp",
  "email",
  "course",
  "courseStartDate",
  "expiresAt",
  "grade",
  "result",
];

const headerAliases: Record<keyof CertificateBatchStudent, string[]> = {
  row: [],
  firstName: ["nombres", "nombre", "firstname", "firstnames", "studentfirstname"],
  lastName: ["apellidos", "apellido", "lastname", "lastnames", "studentlastname"],
  birthDate: ["fechanacimiento", "birthdate", "dateofbirth", "nacimiento"],
  curp: ["curp"],
  email: ["email", "correo", "correoelectronico"],
  course: ["curso", "course", "programa"],
  courseStartDate: ["fechainicio", "fechainiciocurso", "coursestartdate", "startdate", "inicio"],
  expiresAt: [
    "fechavencimiento",
    "vencimiento",
    "vencimientocertificado",
    "fechatermino",
    "fechafin",
    "courseenddate",
    "enddate",
    "termino",
    "fin",
    "expiresat",
  ],
  grade: ["calificacion", "grade"],
  result: ["resultado", "result"],
  observations: ["observaciones", "observacion", "notes", "note", "observations"],
};

const csvLabels: Record<keyof CertificateBatchStudent, string> = {
  row: "fila",
  firstName: "nombres",
  lastName: "apellidos",
  birthDate: "fechaNacimiento",
  curp: "curp",
  email: "email/correo",
  course: "curso",
  courseStartDate: "fechaInicio",
  expiresAt: "fechaVencimiento",
  grade: "calificacion",
  result: "resultado",
  observations: "observaciones",
};

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]/g, "")
    .trim();
}

function normalizeComparable(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeGradeNumber(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, "");
}

export function normalizeCompactText(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function validateRequiredText(
  value: unknown,
  label: string,
  minLength: number,
  maxLength: number,
): { ok: true; value: string } | { ok: false; message: string } {
  const text = normalizeCompactText(value);
  if (!text) return { ok: false, message: `${label} es obligatorio.` };
  if (text.length < minLength) return { ok: false, message: `${label} debe tener al menos ${minLength} caracteres.` };
  if (text.length > maxLength) return { ok: false, message: `${label} debe tener máximo ${maxLength} caracteres.` };
  return { ok: true, value: text };
}

export function validateObservations(
  value: unknown,
  options: { fromCsv?: boolean } = {},
): { ok: true; value: string } | { ok: false; message: string } {
  const text = normalizeCompactText(value);
  if (text.length > 250) return { ok: false, message: "Las observaciones deben tener máximo 250 caracteres." };
  if (options.fromCsv && text.includes(",")) {
    return { ok: false, message: "Las observaciones deben ser breves y no deben contener comas." };
  }
  return { ok: true, value: text };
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

export function validateCertificateResult(value: unknown): { ok: true; result: CertificateResult } | { ok: false; message: string } {
  try {
    return { ok: true, result: normalizeCertificateResult(value) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Resultado inválido." };
  }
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
  return String(value ?? "").replace(/\s+/g, "").toUpperCase();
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
  if (!emailPattern.test(email)) return { ok: false, message: "Ingresa un correo electrónico válido." };
  return { ok: true, email };
}

export function validateDateText(
  value: unknown,
  label: string,
  options: { required?: boolean; min?: string; max?: string; futureMessage?: string } = {},
): { ok: true; value: string } | { ok: false; message: string } {
  const required = options.required ?? true;
  const text = String(value ?? "").trim();
  if (!text) {
    return required ? { ok: false, message: `${label} es obligatoria.` } : { ok: true, value: "" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return { ok: false, message: `${label} debe usar formato YYYY-MM-DD.` };
  const date = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    return { ok: false, message: `${label} no es una fecha válida.` };
  }
  if (options.min && text < options.min) return { ok: false, message: `${label} no puede ser anterior a ${options.min}.` };
  if (options.max && text > options.max) {
    return { ok: false, message: options.futureMessage ?? `${label} no puede ser posterior a ${options.max}.` };
  }
  return { ok: true, value: text };
}

export function parseCsvRecords(text: string): { records: Array<{ row: number; fields: string[] }>; errors: CertificateBatchError[] } {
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
    records: records.filter((record, index) => record.fields.some((entry) => entry.trim().length > 0) || index < records.length - 1),
    errors,
  };
}

function validateStudent(
  row: number,
  raw: Record<keyof CertificateBatchStudent, string>,
  errors: CertificateBatchError[],
  options: { fromCsv?: boolean } = {},
): CertificateBatchStudent | null {
  const firstName = validateRequiredText(raw.firstName, "Nombre(s)", 2, 120);
  if (!firstName.ok) errors.push({ row, message: firstName.message });
  const lastName = validateRequiredText(raw.lastName, "Apellido(s)", 2, 160);
  if (!lastName.ok) errors.push({ row, message: lastName.message });
  const course = validateRequiredText(raw.course, "Curso", 2, 180);
  if (!course.ok) errors.push({ row, message: course.message });

  const birthDate = validateDateText(raw.birthDate, "Fecha de nacimiento", {
    min: earliestBirthDate,
    max: todayIsoDate(),
    futureMessage: "La fecha de nacimiento no puede ser posterior a la fecha actual.",
  });
  if (!birthDate.ok) errors.push({ row, message: birthDate.message });
  const courseStartDate = validateDateText(raw.courseStartDate, "Fecha de inicio del curso");
  if (!courseStartDate.ok) errors.push({ row, message: courseStartDate.message });
  const expiresAt = validateDateText(raw.expiresAt, "Fecha de vencimiento del certificado", { required: false });
  if (!expiresAt.ok) errors.push({ row, message: expiresAt.message });

  if (courseStartDate.ok && expiresAt.ok && expiresAt.value && expiresAt.value < courseStartDate.value) {
    errors.push({ row, message: "La fecha de vencimiento del certificado debe ser posterior o igual a la fecha de inicio del curso." });
  }

  const curp = validateCurp(raw.curp);
  if (!curp.ok) errors.push({ row, message: curp.message });
  const email = validateEmail(raw.email);
  if (!email.ok) errors.push({ row, message: email.message });
  const grade = validateGrade(raw.grade);
  if (!grade.ok) errors.push({ row, message: grade.message });
  const result = validateCertificateResult(raw.result);
  if (!result.ok) errors.push({ row, message: result.message });
  const observations = validateObservations(raw.observations, options);
  if (!observations.ok) errors.push({ row, message: observations.message });

  const valid =
    firstName.ok &&
    lastName.ok &&
    course.ok &&
    birthDate.ok &&
    courseStartDate.ok &&
    expiresAt.ok &&
    (!expiresAt.value || expiresAt.value >= courseStartDate.value) &&
    curp.ok &&
    email.ok &&
    grade.ok &&
    result.ok &&
    observations.ok;

  if (!valid) return null;

  return {
    row,
    firstName: firstName.value,
    lastName: lastName.value,
    birthDate: birthDate.value,
    curp: curp.curp,
    email: email.email,
    course: course.value,
    courseStartDate: courseStartDate.value,
    expiresAt: expiresAt.value,
    grade: grade.grade,
    result: result.result,
    observations: observations.value,
  };
}

function appendDuplicateCsvErrors(students: CertificateBatchStudent[], errors: CertificateBatchError[]) {
  const seen = new Map<string, CertificateBatchStudent>();
  for (const student of students) {
    const key = `${normalizeCurp(student.curp)}|${normalizeComparable(student.course)}`;
    const previous = seen.get(key);
    if (previous) {
      errors.push({
        row: student.row ?? 0,
        message: `Registro duplicado dentro del CSV para ${student.firstName} ${student.lastName} en el curso ${student.course}. Ya aparece en la fila ${previous.row ?? "anterior"}.`,
      });
      continue;
    }
    seen.set(key, student);
  }
}

export function parseManualCertificateEntries(text: string): CertificateBatchParseResult {
  const errors: CertificateBatchError[] = [];
  const warnings: CertificateBatchError[] = [];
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
    if (fields.length !== 10 && fields.length !== 11) {
      errors.push({
        row: index + 1,
        message: "Usa 10 u 11 columnas: nombres, apellidos, fechaNacimiento, CURP, email, curso, fechaInicio, fechaVencimiento, calificación, resultado, observaciones.",
      });
      return;
    }

    const student = validateStudent(index + 1, {
      row: "",
      firstName: fields[0] ?? "",
      lastName: fields[1] ?? "",
      birthDate: fields[2] ?? "",
      curp: fields[3] ?? "",
      email: fields[4] ?? "",
      course: fields[5] ?? "",
      courseStartDate: fields[6] ?? "",
      expiresAt: fields[7] ?? "",
      grade: fields[8] ?? "",
      result: fields[9] ?? "",
      observations: fields[10] ?? "",
    }, errors);
    if (student) students.push(student);
  });

  appendDuplicateCsvErrors(students, errors);

  if (students.length === 0 && errors.length === 0) {
    errors.push({ row: 0, message: "Agrega al menos una persona con los campos requeridos." });
  }

  return { students, errors, warnings };
}

export function parseCertificateCsv(text: string): CertificateBatchParseResult {
  const { records, errors } = parseCsvRecords(text);
  const warnings: CertificateBatchError[] = [];
  const students: CertificateBatchStudent[] = [];

  if (!text.trim()) {
    return { students, errors: [{ row: 0, message: "El archivo CSV está vacío." }], warnings };
  }

  if (records.length === 0) return { students, errors, warnings };

  const headers = records[0].fields.map(normalizeHeader);
  const indexes = Object.entries(headerAliases).reduce((acc, [field, aliases]) => {
    acc[field as keyof CertificateBatchStudent] = aliases.length > 0 ? headers.findIndex((header) => aliases.includes(header)) : -1;
    return acc;
  }, {} as Record<keyof CertificateBatchStudent, number>);
  const issueDateIndex = headers.findIndex((header) => ["fechaemision", "issuedate", "emision"].includes(header));
  const recognizedHeaderCount = Object.entries(indexes)
    .filter(([field]) => field !== "row")
    .filter(([, index]) => index >= 0).length;
  const hasHeader = recognizedHeaderCount > 0 || issueDateIndex >= 0;

  if (hasHeader) {
    if (issueDateIndex >= 0) {
      warnings.push({ row: records[0].row, message: "La columna fechaEmision se ignora porque la fecha de emisión se asigna automáticamente." });
    }

    for (const field of requiredCsvFields) {
      if (indexes[field] < 0) {
        errors.push({ row: records[0].row, message: `Falta columna ${csvLabels[field]}.` });
      }
    }
    if (errors.length > 0) return { students, errors, warnings };

    records.slice(1).forEach((record) => {
      if (!record.fields.some((field) => field.trim())) {
        errors.push({ row: record.row, message: "Fila vacía." });
        return;
      }
      const expectedColumns = records[0].fields.length;
      if (indexes.observations >= 0 && record.fields.length > expectedColumns) {
        errors.push({ row: record.row, message: "Las observaciones deben ser breves y no deben contener comas." });
        return;
      }
      const student = validateStudent(record.row, {
        row: "",
        firstName: record.fields[indexes.firstName] ?? "",
        lastName: record.fields[indexes.lastName] ?? "",
        birthDate: record.fields[indexes.birthDate] ?? "",
        curp: record.fields[indexes.curp] ?? "",
        email: record.fields[indexes.email] ?? "",
        course: record.fields[indexes.course] ?? "",
        courseStartDate: record.fields[indexes.courseStartDate] ?? "",
        expiresAt: record.fields[indexes.expiresAt] ?? "",
        grade: record.fields[indexes.grade] ?? "",
        result: record.fields[indexes.result] ?? "",
        observations: indexes.observations >= 0 ? record.fields[indexes.observations] ?? "" : "",
      }, errors, { fromCsv: true });
      if (student) students.push(student);
    });
  } else {
    records.forEach((record) => {
      if (!record.fields.some((field) => field.trim())) {
        errors.push({ row: record.row, message: "Fila vacía." });
        return;
      }
      if (record.fields.length > certificateCsvFieldOrder.length) {
        errors.push({ row: record.row, message: "Las observaciones deben ser breves y no deben contener comas." });
        return;
      }
      if (record.fields.length !== 10 && record.fields.length !== 11) {
        errors.push({ row: record.row, message: "Usa 10 u 11 columnas en el orden documentado o agrega la fila de encabezados." });
        return;
      }
      const raw = certificateCsvFieldOrder.reduce((acc, field, index) => {
        acc[field] = record.fields[index] ?? "";
        return acc;
      }, { row: "" } as Record<keyof CertificateBatchStudent, string>);
      const student = validateStudent(record.row, raw, errors, { fromCsv: true });
      if (student) students.push(student);
    });
  }

  appendDuplicateCsvErrors(students, errors);

  if (students.length === 0 && errors.length === 0) {
    errors.push({ row: 0, message: "El CSV no contiene estudiantes." });
  }

  return { students, errors, warnings };
}

export function summarizeBatchErrors(errors: CertificateBatchError[]): string {
  return errors
    .slice(0, 8)
    .map((error) => (error.row > 0 ? `Fila ${error.row}: ${error.message}` : error.message))
    .join(" ");
}
