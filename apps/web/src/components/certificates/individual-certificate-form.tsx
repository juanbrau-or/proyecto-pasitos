"use client";

import { Plus } from "lucide-react";
import { useActionState, useMemo, useState } from "react";

interface CertificateActionState {
  message: string;
  errors: string[];
  warnings?: string[];
}

type ServerAction = (state: CertificateActionState, formData: FormData) => CertificateActionState | Promise<CertificateActionState>;

const emptyActionState: CertificateActionState = {
  message: "",
  errors: [],
  warnings: [],
};

const curpPattern = "[A-Za-z][AaEeIiOoUuXx][A-Za-z]{2}[0-9]{2}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])[HhMm][A-Za-z]{5}[A-Za-z0-9][0-9]";

export function IndividualCertificateForm({
  action,
  submitLabel,
}: {
  action: ServerAction;
  submitLabel: string;
}) {
  const [state, formAction, isPending] = useActionState(action, emptyActionState);
  const [courseStartDate, setCourseStartDate] = useState("");
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  return (
    <form action={formAction} className="form-grid">
      {state.errors.length > 0 ? (
        <div className="notice error-notice">
          <strong>{state.message || "No fue posible emitir el certificado."}</strong>
          <ul className="error-list">
            {state.errors.map((error, index) => (
              <li key={`${error}-${index}`}>{error}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="firstName">Nombre(s)</label>
          <input id="firstName" name="firstName" required minLength={2} maxLength={120} autoComplete="given-name" />
        </div>
        <div className="field">
          <label htmlFor="lastName">Apellido(s)</label>
          <input id="lastName" name="lastName" required minLength={2} maxLength={160} autoComplete="family-name" />
        </div>
      </div>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="birthDate">Fecha de nacimiento</label>
          <input id="birthDate" name="birthDate" type="date" min="1900-01-01" max={today} required />
        </div>
        <div className="field">
          <label htmlFor="curp">CURP</label>
          <input
            id="curp"
            name="curp"
            required
            minLength={18}
            maxLength={18}
            pattern={curpPattern}
            autoCapitalize="characters"
            title="La CURP debe tener un formato válido de 18 caracteres."
          />
        </div>
      </div>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="email">Correo electrónico</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div className="field">
          <label htmlFor="course">Curso</label>
          <input id="course" name="course" required minLength={2} maxLength={180} />
        </div>
      </div>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="courseStartDate">Fecha de inicio del curso</label>
          <input
            id="courseStartDate"
            name="courseStartDate"
            type="date"
            required
            value={courseStartDate}
            onChange={(event) => setCourseStartDate(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="expiresAt">Fecha de vencimiento del certificado</label>
          <input id="expiresAt" name="expiresAt" type="date" min={courseStartDate || undefined} />
        </div>
      </div>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="grade">Calificación</label>
          <input id="grade" name="grade" type="number" min="0" max="100" step="0.01" inputMode="decimal" required />
        </div>
        <div className="field">
          <label htmlFor="result">Resultado</label>
          <select id="result" name="result" required defaultValue="ACREDITADO">
            <option value="ACREDITADO">Acreditado</option>
            <option value="NO_ACREDITADO">No acreditado</option>
            <option value="PENDIENTE">Pendiente</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="observations">Observaciones opcionales</label>
        <textarea id="observations" name="observations" maxLength={250} />
      </div>
      <p className="page-description" style={{ margin: 0 }}>
        La fecha de emisión se asigna automáticamente. El vencimiento puede quedar vacío.
      </p>
      <button className="button" type="submit" disabled={isPending}>
        <Plus size={17} /> {isPending ? "Procesando..." : submitLabel}
      </button>
    </form>
  );
}
