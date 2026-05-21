import { Download, Eye, Upload } from "lucide-react";
import Link from "next/link";
import { uploadSecureFileAction } from "@/app/actions/secure-files";
import { requirePagePermission } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { formatBytes, formatDateTime } from "@/lib/format";
import { can } from "@/lib/rbac";
import { canPreviewMime } from "@/lib/secure-files";
import { truncateMiddle } from "@/lib/hash";

export default async function FilesPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; uploaded?: string }>;
}) {
  const user = await requirePagePermission("VIEW_FILE_METADATA");
  const params = await searchParams;
  const files = await prisma.secureFile.findMany({ orderBy: { createdAt: "desc" }, take: 80 });
  const previewFile = params.preview ? files.find((file) => file.id === params.preview) : null;
  const canUpload = can(user.role, "UPLOAD_FILE");
  const canPreview = can(user.role, "PREVIEW_FILE");
  const canDownload = can(user.role, "DOWNLOAD_FILE");

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Expedientes seguros</p>
          <h1 className="page-title">Archivos cifrados</h1>
          <p className="page-description">Los archivos se almacenan cifrados con AES-256-GCM. Solo ADMIN y STAFF pueden recuperar contenido desencriptado.</p>
        </div>
      </header>

      {params.uploaded ? <div className="notice">Expediente cifrado y almacenado correctamente.</div> : null}

      <section className="grid grid-2" style={{ marginBottom: 18 }}>
        {canUpload ? (
          <div className="card">
            <h2 className="section-title">Subir expediente</h2>
            <form action={uploadSecureFileAction} className="form-grid">
              <div className="field">
                <label htmlFor="subjectName">Persona o asunto</label>
                <input id="subjectName" name="subjectName" required />
              </div>
              <div className="field">
                <label htmlFor="description">Descripcion</label>
                <textarea id="description" name="description" />
              </div>
              <div className="field">
                <label htmlFor="file">Archivo</label>
                <input id="file" name="file" type="file" required />
              </div>
              <button className="button" type="submit"><Upload size={17} /> Cifrar y subir</button>
            </form>
          </div>
        ) : null}

        <div className="card">
          <h2 className="section-title">Preview autorizado</h2>
          {previewFile && canPreview && canPreviewMime(previewFile.mimeType) ? (
            <iframe className="preview-frame" src={`/api/secure-files/${previewFile.id}/preview`} title={`Preview ${previewFile.originalName}`} />
          ) : (
            <p className="page-description">Selecciona un expediente compatible. LECTOR solo ve metadatos.</p>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Expedientes registrados</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Asunto</th>
                <th>Archivo</th>
                <th>Metadatos</th>
                <th>Huella</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => (
                <tr key={file.id}>
                  <td>
                    <strong>{file.subjectName}</strong>
                    <p className="page-description" style={{ margin: "4px 0 0" }}>{file.description ?? "Sin descripcion"}</p>
                  </td>
                  <td>{file.originalName}<br /><span className="page-description">{file.mimeType}</span></td>
                  <td>{formatBytes(file.byteSize)}<br />{formatDateTime(file.createdAt)}</td>
                  <td className="hash">{truncateMiddle(file.contentHash)}</td>
                  <td>
                    <div className="button-row">
                      {canPreview && canPreviewMime(file.mimeType) ? <Link className="secondary-button" href={`/dashboard/files?preview=${file.id}`}><Eye size={15} /> Preview</Link> : null}
                      {canDownload ? <Link className="button" href={`/api/secure-files/${file.id}/download`}><Download size={15} /> Descargar</Link> : null}
                      {!canPreview && !canDownload ? <span className="page-description">Solo metadatos</span> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
