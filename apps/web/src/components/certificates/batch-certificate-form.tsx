"use client";

import { Download, FileText, Upload } from "lucide-react";
import { useMemo, useState, type ChangeEvent } from "react";
import {
  certificateCsvHeaders,
  parseCertificateCsv,
  parseManualCertificateEntries,
  resultLabel,
  type CertificateBatchParseResult,
} from "@/lib/certificate-batch";

type BatchMode = "manual" | "csv";
type ServerAction = (formData: FormData) => void | Promise<void>;

const emptyCsvResult: CertificateBatchParseResult = {
  students: [],
  errors: [{ row: 0, message: "Selecciona un archivo CSV." }],
};

export function BatchCertificateForm({
  action,
  submitLabel,
}: {
  action: ServerAction;
  submitLabel: string;
}) {
  const [mode, setMode] = useState<BatchMode>("manual");
  const [manualEntries, setManualEntries] = useState("");
  const [csvResult, setCsvResult] = useState<CertificateBatchParseResult>(emptyCsvResult);
  const [csvFileName, setCsvFileName] = useState("");
  const manualResult = useMemo(() => parseManualCertificateEntries(manualEntries), [manualEntries]);
  const result = mode === "manual" ? manualResult : csvResult;
  const canSubmit = result.students.length > 0 && result.errors.length === 0;

  async function handleCsvChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setCsvFileName("");
      setCsvResult(emptyCsvResult);
      return;
    }

    setCsvFileName(file.name);
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setCsvResult({ students: [], errors: [{ row: 0, message: "El archivo debe tener extensión .csv." }] });
      return;
    }

    setCsvResult(parseCertificateCsv(await file.text()));
  }

  return (
    <form action={action} className="form-grid">
      <div className="button-row" role="tablist" aria-label="Modo de captura">
        <button className={mode === "manual" ? "button" : "outline-button"} type="button" onClick={() => setMode("manual")}>
          <FileText size={17} /> Captura manual
        </button>
        <button className={mode === "csv" ? "button" : "outline-button"} type="button" onClick={() => setMode("csv")}>
          <Upload size={17} /> Carga CSV
        </button>
      </div>
      <input type="hidden" name="batchMode" value={mode} />

      {mode === "manual" ? (
        <div className="field">
          <label htmlFor="manualEntries">Estudiantes y calificación</label>
          <textarea
            id="manualEntries"
            name="manualEntries"
            required
            value={manualEntries}
            onChange={(event) => setManualEntries(event.target.value)}
            placeholder={"Ana Maria, Lopez Hernandez, 2001-05-18, LOHA010518MJCPRNA4, ana@example.com, Puericultura, 2026-01-10, 2026-03-20, 95, ACREDITADO, 2026-03-28"}
          />
        </div>
      ) : (
        <>
          <div className="csv-format-note">
            <p>
              El CSV debe incluir las columnas: {certificateCsvHeaders.join(", ")}.
            </p>
            <p>
              Puedes descargar la plantilla, llenarla con datos ficticios o autorizados y subirla aquí.
            </p>
            <a className="outline-button" href="/demo/plantilla-certificados.csv" download>
              <Download size={17} /> Descargar plantilla CSV
            </a>
          </div>
          <div className="field">
            <label htmlFor="csvFile">Archivo CSV</label>
            <input id="csvFile" name="csvFile" type="file" accept=".csv,text/csv" required onChange={handleCsvChange} />
          </div>
        </>
      )}

      <div className="batch-preview">
        <div className="button-row" style={{ justifyContent: "space-between" }}>
          <strong>{result.students.length} certificados detectados</strong>
          {csvFileName ? <span className="hash">{csvFileName}</span> : null}
        </div>

        {result.errors.length > 0 ? (
          <ul className="error-list">
            {result.errors.map((error, index) => (
              <li key={`${error.row}-${index}`}>{error.row > 0 ? `Fila ${error.row}: ` : ""}{error.message}</li>
            ))}
          </ul>
        ) : null}

        {result.students.length > 0 ? (
          <div className="table-wrap compact-preview">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Curso</th>
                  <th>Resultado</th>
                  <th>Calificación</th>
                </tr>
              </thead>
              <tbody>
                {result.students.slice(0, 8).map((student, index) => (
                  <tr key={`${student.curp}-${index}`}>
                    <td>{student.firstName} {student.lastName}</td>
                    <td>{student.course}</td>
                    <td>{resultLabel(student.result)}</td>
                    <td>{student.grade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {result.students.length > 8 ? <p className="page-description">Se muestran 8 de {result.students.length} registros.</p> : null}
          </div>
        ) : null}
      </div>

      <button className="secondary-button" type="submit" disabled={!canSubmit}>
        <Upload size={17} /> {submitLabel}
      </button>
    </form>
  );
}
