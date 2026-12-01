import { describe, expect, it } from "vitest";
import {
  certificateCsvHeaders,
  parseCertificateCsv,
  parseManualCertificateEntries,
  validateGrade,
  type CertificateBatchError,
} from "@/lib/certificate-batch";

const header = certificateCsvHeaders.join(",");
const ana = "Ana,López Pérez,2001-05-10,LOPA010510MDFPRN09,ana@example.com,Puericultura,2026-02-01,2027-02-01,95.5,ACREDITADO,Buen desempeño";
const carlos = "Carlos,García,1999-01-01,GARC990101HJCRRL05,carlos@example.com,Primeros auxilios,2026-03-01,,80,NO_ACREDITADO,";

function csv(...rows: string[]): string {
  return `${rows.join("\n")}\n`;
}

function hasError(errors: CertificateBatchError[], row: number, fragment: string): boolean {
  return errors.some((error) => error.row === row && error.message.includes(fragment));
}

describe("parseCertificateCsv", () => {
  it("parses valid rows and skips the header row", () => {
    const result = parseCertificateCsv(csv(header, ana, carlos));

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.students).toHaveLength(2);
    expect(result.students.map((student) => student.firstName)).toEqual(["Ana", "Carlos"]);
    expect(result.students[0]).toMatchObject({
      row: 2,
      curp: "LOPA010510MDFPRN09",
      grade: "95.5",
      result: "ACREDITADO",
      expiresAt: "2027-02-01",
      observations: "Buen desempeño",
    });
    expect(result.students[1]).toMatchObject({ row: 3, expiresAt: "", observations: "" });
  });

  it("accepts rows without a header when they follow the documented order", () => {
    const result = parseCertificateCsv(csv(ana, carlos));

    expect(result.errors).toEqual([]);
    expect(result.students.map((student) => student.row)).toEqual([1, 2]);
  });

  it("normalizes CURP, email and result", () => {
    const row = "Ana,López,2001-05-10,lopa010510mdfprn09,ANA@Example.COM,Puericultura,2026-02-01,,100.00,no acreditado,";
    const result = parseCertificateCsv(csv(header, row));

    expect(result.errors).toEqual([]);
    expect(result.students[0]).toMatchObject({
      curp: "LOPA010510MDFPRN09",
      email: "ana@example.com",
      grade: "100",
      result: "NO_ACREDITADO",
    });
  });

  it("reports one error per invalid field with its row number", () => {
    const rows = [
      "Ana,López,2001-05-10,NOT-A-CURP,ana@example.com,Curso A,2026-02-01,,90,ACREDITADO,",
      "Ana,López,2001-05-10,LOPA010510MDFPRN09,ana@,Curso B,2026-02-01,,90,ACREDITADO,",
      "Ana,López,2001-05-10,LOPA010510MDFPRN09,ana@example.com,Curso C,2026-02-01,,101,ACREDITADO,",
      "Ana,López,2001-05-10,LOPA010510MDFPRN09,ana@example.com,Curso D,2026-02-01,,90,APROBADO,",
      "Ana,López,2999-01-01,LOPA010510MDFPRN09,ana@example.com,Curso E,2026-02-01,,90,ACREDITADO,",
      "Ana,López,2001-05-10,LOPA010510MDFPRN09,ana@example.com,Curso F,2026-02-01,2026-01-01,90,ACREDITADO,",
      "Ana,López,2001-05-10,LOPA010510MDFPRN09,ana@example.com,Curso G,2026-02-30,,90,ACREDITADO,",
    ];
    const result = parseCertificateCsv(csv(header, ...rows));

    expect(result.students).toEqual([]);
    expect(hasError(result.errors, 2, "CURP")).toBe(true);
    expect(hasError(result.errors, 3, "correo electrónico válido")).toBe(true);
    expect(hasError(result.errors, 4, "calificación")).toBe(true);
    expect(hasError(result.errors, 5, "resultado")).toBe(true);
    expect(hasError(result.errors, 6, "fecha de nacimiento no puede ser posterior")).toBe(true);
    expect(hasError(result.errors, 7, "posterior o igual")).toBe(true);
    expect(hasError(result.errors, 8, "no es una fecha válida")).toBe(true);
  });

  it("rejects a header that is missing a required column", () => {
    const incompleteHeader = certificateCsvHeaders.filter((column) => column !== "curp").join(",");
    const result = parseCertificateCsv(csv(incompleteHeader));

    expect(result.students).toEqual([]);
    expect(hasError(result.errors, 1, "Falta columna curp")).toBe(true);
  });

  it("rejects observations containing commas", () => {
    const result = parseCertificateCsv(csv(header, `${carlos}Muy bien, sin faltas`));

    expect(result.students).toEqual([]);
    expect(hasError(result.errors, 2, "no deben contener comas")).toBe(true);
  });

  it("ignores a legacy fechaEmision column with a warning", () => {
    const result = parseCertificateCsv(csv(`${header},fechaEmision`, `${ana},2026-06-01`));

    expect(result.errors).toEqual([]);
    expect(result.students).toHaveLength(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].message).toContain("fechaEmision");
  });

  it("rejects an empty file", () => {
    expect(parseCertificateCsv("").errors).toEqual([{ row: 0, message: "El archivo CSV está vacío." }]);
  });
});

describe("duplicate detection inside a batch", () => {
  it("flags the same CURP and course, ignoring case and accents in the course", () => {
    const duplicate = "Ana,López,2001-05-10,lopa010510mdfprn09,otra@example.com,PUERICULTURA,2026-04-01,,88,ACREDITADO,";
    const result = parseCertificateCsv(csv(header, ana, duplicate));

    expect(hasError(result.errors, 3, "Registro duplicado")).toBe(true);
    expect(hasError(result.errors, 3, "fila 2")).toBe(true);
  });

  it("allows the same person in a different course", () => {
    const otherCourse = "Ana,López,2001-05-10,LOPA010510MDFPRN09,ana@example.com,Primeros auxilios,2026-04-01,,88,ACREDITADO,";
    const result = parseCertificateCsv(csv(header, ana, otherCourse));

    expect(result.errors).toEqual([]);
    expect(result.students).toHaveLength(2);
  });

  it("applies the same rule to manual entries", () => {
    const result = parseManualCertificateEntries([ana, ana].join("\n"));

    expect(hasError(result.errors, 2, "Registro duplicado")).toBe(true);
  });
});

describe("parseManualCertificateEntries", () => {
  it("accepts 10 or 11 columns per line", () => {
    const tenColumns = carlos.slice(0, carlos.lastIndexOf(","));
    const result = parseManualCertificateEntries([ana, tenColumns].join("\n"));

    expect(result.errors).toEqual([]);
    expect(result.students).toHaveLength(2);
  });

  it("rejects lines with the wrong number of columns", () => {
    const result = parseManualCertificateEntries("Ana,López,2001-05-10");

    expect(hasError(result.errors, 1, "10 u 11 columnas")).toBe(true);
  });
});

describe("validateGrade", () => {
  it.each([
    ["0", "0"],
    ["95.50", "95.5"],
    ["100", "100"],
    ["100.00", "100"],
  ])("accepts %s as %s", (input, expected) => {
    expect(validateGrade(input)).toEqual({ ok: true, grade: expected });
  });

  it.each(["", "-1", "100.01", "9.999", "abc"])("rejects %j", (input) => {
    expect(validateGrade(input).ok).toBe(false);
  });
});
