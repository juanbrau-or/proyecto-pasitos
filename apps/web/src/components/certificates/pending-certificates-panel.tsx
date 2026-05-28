"use client";

import { CheckSquare, PenLine, Square, XCircle } from "lucide-react";
import { useState, type FormEvent } from "react";

type ServerAction = (formData: FormData) => void | Promise<void>;

export interface PendingCertificateRow {
  id: string;
  studentName: string;
  course: string;
  grade: string;
  createdBy: string;
  issueDate: string;
}

export function PendingCertificatesPanel({
  certificates,
  signAction,
  rejectAction,
}: {
  certificates: PendingCertificateRow[];
  signAction: ServerAction;
  rejectAction: ServerAction;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const allSelected = certificates.length > 0 && selectedIds.length === certificates.length;
  const selectedCount = selectedIds.length;

  function toggleCertificate(certificateId: string) {
    setSelectedIds((current) =>
      current.includes(certificateId) ? current.filter((id) => id !== certificateId) : [...current, certificateId],
    );
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : certificates.map((certificate) => certificate.id));
  }

  function confirmRejection(event: FormEvent<HTMLFormElement>) {
    if (!window.confirm("Confirmar rechazo del certificado pendiente.")) {
      event.preventDefault();
    }
  }

  return (
    <section className="card" style={{ marginBottom: 18 }}>
      <div className="page-header" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="section-title">Pendientes de firma institucional</h2>
          <p className="page-description">Selecciona certificados creados por STAFF, firmalos en lote o rechazalos con motivo.</p>
        </div>
      </div>

      <form id="pending-sign-form" action={signAction} />
      <div className="button-row" style={{ marginBottom: 12 }}>
        <button className="outline-button" type="button" onClick={toggleAll}>
          {allSelected ? <CheckSquare size={17} /> : <Square size={17} />} {allSelected ? "Deseleccionar todo" : "Seleccionar todo"}
        </button>
        <span className="selection-count">{selectedCount} seleccionados</span>
        <button className="button" type="submit" form="pending-sign-form" disabled={selectedCount === 0}>
          <PenLine size={17} /> Firmar seleccionados
        </button>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Seleccion</th>
              <th>Persona</th>
              <th>Curso</th>
              <th>Calificacion</th>
              <th>Creado por</th>
              <th>Fecha</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {certificates.map((certificate) => (
              <tr key={certificate.id}>
                <td>
                  <input
                    type="checkbox"
                    name="certificateIds"
                    value={certificate.id}
                    form="pending-sign-form"
                    checked={selectedIds.includes(certificate.id)}
                    onChange={() => toggleCertificate(certificate.id)}
                    aria-label={`Seleccionar ${certificate.id}`}
                  />
                </td>
                <td>{certificate.studentName}<br /><span className="hash">{certificate.id}</span></td>
                <td>{certificate.course}</td>
                <td>{certificate.grade}</td>
                <td>{certificate.createdBy}</td>
                <td>{certificate.issueDate}</td>
                <td>
                  <div className="button-row">
                    <form action={signAction}>
                      <input type="hidden" name="certificateIds" value={certificate.id} />
                      <button className="button" type="submit"><PenLine size={15} /> Firmar</button>
                    </form>
                  </div>
                  <details style={{ marginTop: 10 }}>
                    <summary>Rechazar</summary>
                    <form action={rejectAction} className="form-grid" style={{ marginTop: 10 }} onSubmit={confirmRejection}>
                      <input type="hidden" name="certificateId" value={certificate.id} />
                      <div className="field">
                        <label htmlFor={`reject-${certificate.id}`}>Motivo de rechazo</label>
                        <input id={`reject-${certificate.id}`} name="rejectionReason" required />
                      </div>
                      <button className="danger-button" type="submit"><XCircle size={15} /> Rechazar certificado</button>
                    </form>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
