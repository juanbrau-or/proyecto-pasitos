"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteCertificateAction } from "@/app/actions/certificates";

export function DeleteCertificateForm({ certificateId }: { certificateId: string }) {
  const [confirmed, setConfirmed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <form action={deleteCertificateAction} className="form-grid delete-certificate-form">
      <input type="hidden" name="certificateId" value={certificateId} />
      <label className="checkbox-line">
        <input
          type="checkbox"
          name="confirmDelete"
          required
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        Confirmo eliminar este certificado.
      </label>
      <button className="danger-button" type="button" disabled={!confirmed} onClick={() => setModalOpen(true)}>
        <Trash2 size={15} /> Eliminar certificado
      </button>

      {modalOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby={`delete-title-${certificateId}`}>
            <h3 id={`delete-title-${certificateId}`}>¿Eliminar certificado?</h3>
            <p>
              Esta acción ocultará el certificado de los listados normales y quedará registrada en auditoría. Asegúrate de que
              realmente deseas continuar.
            </p>
            <div className="button-row modal-actions">
              <button className="outline-button" type="button" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button className="danger-button" type="submit">
                Eliminar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
