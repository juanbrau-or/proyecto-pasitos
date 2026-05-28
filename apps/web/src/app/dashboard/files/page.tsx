import { Download, Eye, FolderPlus, MoveRight, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import {
  createSecureFolderAction,
  deleteSecureFileAction,
  moveSecureFileAction,
  uploadSecureFileAction,
} from "@/app/actions/secure-files";
import { requirePagePermission } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { formatBytes, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { backfillDefaultFolder, canPreviewMime } from "@/lib/secure-files";

function userLabel(users: Map<string, string>, userId: string | null | undefined): string {
  if (!userId) return "Sistema";
  return users.get(userId) ?? userId;
}

export default async function FilesPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; uploaded?: string; folderCreated?: string; moved?: string; deleted?: string; folder?: string }>;
}) {
  const user = await requirePagePermission("VIEW_FILE_METADATA");
  const params = await searchParams;
  await backfillDefaultFolder();

  const folders = await prisma.secureFolder.findMany({
    where: { deletedAt: null },
    orderBy: [{ name: "asc" }],
  });
  const selectedFolderId = params.folder && params.folder !== "all" ? params.folder : null;
  const files = await prisma.secureFile.findMany({
    where: {
      deletedAt: null,
      ...(selectedFolderId ? { folderId: selectedFolderId } : {}),
    },
    include: { folder: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const fileUsers = await prisma.user.findMany({
    where: { id: { in: [...new Set(files.map((file) => file.createdByUserId))] } },
    select: { id: true, name: true },
  });
  const usersById = new Map(fileUsers.map((entry) => [entry.id, entry.name]));
  const previewFile = params.preview ? files.find((file) => file.id === params.preview) : null;
  const canCreateFolder = can(user.role, "CREATE_FOLDER");
  const canUpload = can(user.role, "UPLOAD_FILE");
  const canMove = can(user.role, "MOVE_SECURE_FILE");
  const canPreview = can(user.role, "PREVIEW_FILE");
  const canDownload = can(user.role, "DOWNLOAD_FILE");
  const canDelete = can(user.role, "DELETE_SECURE_FILE");

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Expedientes seguros</p>
          <h1 className="page-title">Archivos cifrados</h1>
          <p className="page-description">Los archivos se organizan por carpetas y se almacenan cifrados con AES-256-GCM.</p>
        </div>
      </header>

      {params.uploaded ? <div className="notice">Expediente cifrado y almacenado correctamente.</div> : null}
      {params.folderCreated ? <div className="notice">Carpeta creada correctamente.</div> : null}
      {params.moved ? <div className="notice">Expediente movido de carpeta.</div> : null}
      {params.deleted ? <div className="notice">Expediente eliminado de los listados activos.</div> : null}

      <section className="grid grid-3" style={{ marginBottom: 18 }}>
        {canUpload ? (
          <div className="card">
            <h2 className="section-title">Subir expediente</h2>
            <form action={uploadSecureFileAction} className="form-grid">
              <div className="field">
                <label htmlFor="folderId">Carpeta</label>
                <select id="folderId" name="folderId" defaultValue={selectedFolderId ?? "folder_general"}>
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>{folder.name}</option>
                  ))}
                </select>
              </div>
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

        {canCreateFolder ? (
          <div className="card">
            <h2 className="section-title">Crear carpeta</h2>
            <form action={createSecureFolderAction} className="form-grid">
              <div className="field">
                <label htmlFor="folderName">Nombre</label>
                <input id="folderName" name="name" required />
              </div>
              <div className="field">
                <label htmlFor="folderDescription">Descripcion</label>
                <textarea id="folderDescription" name="description" />
              </div>
              <button className="secondary-button" type="submit"><FolderPlus size={17} /> Crear carpeta</button>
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

      <section className="card" style={{ marginBottom: 18 }}>
        <h2 className="section-title">Carpetas</h2>
        <div className="button-row">
          <Link className={selectedFolderId ? "secondary-button" : "button"} href="/dashboard/files?folder=all">Todas</Link>
          {folders.map((folder) => (
            <Link
              key={folder.id}
              className={selectedFolderId === folder.id ? "button" : "secondary-button"}
              href={`/dashboard/files?folder=${encodeURIComponent(folder.id)}`}
            >
              {folder.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Expedientes registrados</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Archivo</th>
                <th>Beneficiario / asunto</th>
                <th>Carpeta</th>
                <th>Tipo</th>
                <th>Fecha de subida</th>
                <th>Subido por</th>
                <th>Huella</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => {
                const canDeleteFile = canDelete && (user.role === "ADMIN" || file.createdByUserId === user.id);
                return (
                  <tr key={file.id}>
                    <td>{file.originalName}<br /><span className="page-description">{formatBytes(file.byteSize)}</span></td>
                    <td>
                      <strong>{file.subjectName}</strong>
                      <p className="page-description" style={{ margin: "4px 0 0" }}>{file.description ?? "Sin descripcion"}</p>
                    </td>
                    <td>{file.folder?.name ?? "General"}</td>
                    <td>{file.mimeType}</td>
                    <td>{formatDateTime(file.createdAt)}</td>
                    <td>{userLabel(usersById, file.createdByUserId)}</td>
                    <td className="hash">{truncateMiddle(file.contentHash)}</td>
                    <td>
                      <div className="button-row">
                        {canPreview && canPreviewMime(file.mimeType) ? <Link className="secondary-button" href={`/dashboard/files?preview=${file.id}${selectedFolderId ? `&folder=${selectedFolderId}` : ""}`}><Eye size={15} /> Preview</Link> : null}
                        {canDownload ? <Link className="button" href={`/api/secure-files/${file.id}/download`}><Download size={15} /> Descargar</Link> : null}
                        {!canPreview && !canDownload ? <span className="page-description">Solo metadatos</span> : null}
                      </div>

                      {canMove ? (
                        <form action={moveSecureFileAction} className="button-row" style={{ marginTop: 10 }}>
                          <input type="hidden" name="fileId" value={file.id} />
                          <select name="folderId" defaultValue={file.folderId ?? "folder_general"} aria-label={`Mover ${file.originalName}`}>
                            {folders.map((folder) => (
                              <option key={folder.id} value={folder.id}>{folder.name}</option>
                            ))}
                          </select>
                          <button className="secondary-button" type="submit"><MoveRight size={15} /> Mover</button>
                        </form>
                      ) : null}

                      {canDeleteFile ? (
                        <details style={{ marginTop: 10 }}>
                          <summary>Eliminar</summary>
                          <form action={deleteSecureFileAction} className="form-grid" style={{ marginTop: 10 }}>
                            <input type="hidden" name="fileId" value={file.id} />
                            <div className="field">
                              <label htmlFor={`delete-${file.id}`}>Motivo</label>
                              <input id={`delete-${file.id}`} name="deleteReason" required />
                            </div>
                            <label className="button-row" style={{ justifyContent: "flex-start" }}>
                              <input type="checkbox" name="confirmDelete" required /> Confirmo eliminar el expediente.
                            </label>
                            <button className="danger-button" type="submit"><Trash2 size={15} /> Eliminar archivo</button>
                          </form>
                        </details>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
