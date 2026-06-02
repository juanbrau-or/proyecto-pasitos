import { ArrowLeft, Download, Eye, FileText, Folder, FolderPlus, MoveRight, Pencil, Search, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import {
  createSecureFolderAction,
  deleteSecureFileAction,
  deleteSecureFolderAction,
  moveSecureFileAction,
  moveSecureFolderAction,
  renameSecureFolderAction,
  uploadSecureFileAction,
} from "@/app/actions/secure-files";
import { recordAudit } from "@/lib/audit";
import { requirePagePermission } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { formatBytes, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { can } from "@/lib/rbac";
import {
  backfillDefaultFolder,
  canPreviewMime,
  DEFAULT_SECURE_FOLDER_ID,
  folderBreadcrumb,
  listFolderOptions,
} from "@/lib/secure-files";

function userLabel(users: Map<string, string>, userId: string | null | undefined): string {
  if (!userId) return "Sistema";
  return users.get(userId) ?? userId;
}

function folderUrl(folderId: string, q?: string, type?: string): string {
  const params = new URLSearchParams();
  params.set("folder", folderId);
  if (q) params.set("q", q);
  if (type && type !== "all") params.set("type", type);
  return `/dashboard/files?${params.toString()}`;
}

function fileTypeWhere(type: string | undefined) {
  if (!type || type === "all") return {};
  if (type === "pdf") return { mimeType: "application/pdf" };
  if (type === "image") return { mimeType: { startsWith: "image/" } };
  if (type === "text") return { mimeType: { startsWith: "text/" } };
  if (type === "other") {
    return {
      NOT: [
        { mimeType: "application/pdf" },
        { mimeType: { startsWith: "image/" } },
        { mimeType: { startsWith: "text/" } },
      ],
    };
  }
  return {};
}

function fileTypeLabel(type: string | undefined): string {
  return {
    pdf: "PDF",
    image: "Imagenes",
    text: "Texto",
    other: "Otros",
    all: "Todos",
  }[type ?? "all"] ?? "Todos";
}

export default async function FilesPage({
  searchParams,
}: {
  searchParams: Promise<{
    preview?: string;
    uploaded?: string;
    folderCreated?: string;
    folderRenamed?: string;
    folderMoved?: string;
    folderDeleted?: string;
    moved?: string;
    deleted?: string;
    folder?: string;
    q?: string;
    type?: string;
  }>;
}) {
  const user = await requirePagePermission("VIEW_FILE_METADATA");
  const params = await searchParams;
  await backfillDefaultFolder();
  await recordAudit({
    actor: user,
    action: "SECURE_FILE_METADATA_READ",
    resourceType: "secure_file",
    status: "SUCCESS",
    detail: "Opened secure file explorer",
  });

  const requestedFolderId = params.folder?.trim() || DEFAULT_SECURE_FOLDER_ID;
  const currentFolder =
    (await prisma.secureFolder.findFirst({
      where: { id: requestedFolderId, deletedAt: null },
      select: { id: true, name: true, parentId: true },
    })) ??
    (await prisma.secureFolder.findFirst({
      where: { id: DEFAULT_SECURE_FOLDER_ID, deletedAt: null },
      select: { id: true, name: true, parentId: true },
    }));

  const currentFolderId = currentFolder?.id ?? DEFAULT_SECURE_FOLDER_ID;
  const [folders, folderOptions, breadcrumb] = await Promise.all([
    prisma.secureFolder.findMany({
      where: { deletedAt: null, parentId: currentFolderId },
      orderBy: [{ name: "asc" }],
      include: {
        _count: {
          select: {
            files: { where: { deletedAt: null } },
            children: { where: { deletedAt: null } },
          },
        },
      },
    }),
    listFolderOptions(),
    folderBreadcrumb(currentFolderId),
  ]);

  const q = params.q?.trim() ?? "";
  const type = params.type ?? "all";
  const files = await prisma.secureFile.findMany({
    where: {
      deletedAt: null,
      folderId: currentFolderId,
      ...fileTypeWhere(type),
      ...(q
        ? {
            OR: [
              { originalName: { contains: q } },
              { subjectName: { contains: q } },
              { description: { contains: q } },
            ],
          }
        : {}),
    },
    include: { folder: true },
    orderBy: { createdAt: "desc" },
    take: 120,
  });
  const fileUsers = await prisma.user.findMany({
    where: { id: { in: [...new Set(files.map((file) => file.createdByUserId))] } },
    select: { id: true, name: true },
  });
  const usersById = new Map(fileUsers.map((entry) => [entry.id, entry.name]));
  const previewFile = params.preview ? files.find((file) => file.id === params.preview) : null;
  const canCreateFolder = can(user.role, "CREATE_FOLDER");
  const canRenameFolder = can(user.role, "RENAME_FOLDER");
  const canMoveFolder = can(user.role, "MOVE_FOLDER");
  const canDeleteFolder = can(user.role, "DELETE_FOLDER");
  const canUpload = can(user.role, "UPLOAD_FILE");
  const canMove = can(user.role, "MOVE_SECURE_FILE");
  const canPreview = can(user.role, "PREVIEW_FILE");
  const canDownload = can(user.role, "DOWNLOAD_FILE");
  const canDelete = can(user.role, "DELETE_SECURE_FILE");
  const parentFolderId = breadcrumb.length > 1 ? breadcrumb[breadcrumb.length - 2]?.id : null;

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Expedientes seguros</p>
          <h1 className="page-title">Explorador de archivos</h1>
          <p className="page-description">Navega carpetas anidadas, sube expedientes cifrados y recupera contenido solo con permisos autorizados.</p>
        </div>
      </header>

      {params.uploaded ? <div className="notice">Expediente cifrado y almacenado correctamente.</div> : null}
      {params.folderCreated ? <div className="notice">Carpeta creada correctamente.</div> : null}
      {params.folderRenamed ? <div className="notice">Carpeta renombrada correctamente.</div> : null}
      {params.folderMoved ? <div className="notice">Carpeta movida correctamente.</div> : null}
      {params.folderDeleted ? <div className="notice">Carpeta vacia eliminada correctamente.</div> : null}
      {params.moved ? <div className="notice">Expediente movido de carpeta.</div> : null}
      {params.deleted ? <div className="notice">Expediente eliminado de los listados activos.</div> : null}

      <section className="explorer-shell">
        <div className="explorer-topbar">
          <nav className="breadcrumb" aria-label="Ruta actual">
            {breadcrumb.map((folder, index) => (
              <span key={folder.id} className="breadcrumb-item">
                {index > 0 ? <span className="breadcrumb-separator">/</span> : null}
                {index === breadcrumb.length - 1 ? (
                  <strong>{folder.name}</strong>
                ) : (
                  <Link href={folderUrl(folder.id)}>{folder.name}</Link>
                )}
              </span>
            ))}
          </nav>

          <div className="button-row">
            {parentFolderId ? (
              <Link className="outline-button" href={folderUrl(parentFolderId, q, type)}>
                <ArrowLeft size={17} /> Volver
              </Link>
            ) : null}
            <form action="/dashboard/files" className="explorer-search">
              <input type="hidden" name="folder" value={currentFolderId} />
              <div className="field">
                <label htmlFor="fileSearch">Buscar</label>
                <div className="input-with-icon">
                  <Search size={16} />
                  <input id="fileSearch" name="q" defaultValue={q} placeholder="Nombre, beneficiario o descripcion" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="typeFilter">Tipo</label>
                <select id="typeFilter" name="type" defaultValue={type}>
                  <option value="all">Todos</option>
                  <option value="pdf">PDF</option>
                  <option value="image">Imagenes</option>
                  <option value="text">Texto</option>
                  <option value="other">Otros</option>
                </select>
              </div>
              <button className="secondary-button" type="submit"><Search size={17} /> Filtrar</button>
            </form>
          </div>
        </div>

        <div className="explorer-actions">
          {canCreateFolder ? (
            <details>
              <summary className="button"><FolderPlus size={17} /> Nueva carpeta</summary>
              <form action={createSecureFolderAction} className="form-grid inline-panel">
                <input type="hidden" name="currentFolderId" value={currentFolderId} />
                <div className="field">
                  <label htmlFor="folderName">Nombre</label>
                  <input id="folderName" name="name" required />
                </div>
                <div className="field">
                  <label htmlFor="folderDescription">Descripcion</label>
                  <textarea id="folderDescription" name="description" />
                </div>
                <button className="secondary-button" type="submit"><FolderPlus size={17} /> Crear</button>
              </form>
            </details>
          ) : null}

          {canUpload ? (
            <details>
              <summary className="button"><Upload size={17} /> Subir archivo</summary>
              <form action={uploadSecureFileAction} className="form-grid inline-panel">
                <input type="hidden" name="folderId" value={currentFolderId} />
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
                <button className="secondary-button" type="submit"><Upload size={17} /> Cifrar y subir</button>
              </form>
            </details>
          ) : null}

          <span className="selection-count">{folders.length} carpetas, {files.length} archivos, filtro: {fileTypeLabel(type)}</span>
        </div>

        {previewFile && canPreview && canPreviewMime(previewFile.mimeType) ? (
          <section className="preview-panel">
            <div className="button-row" style={{ justifyContent: "space-between" }}>
              <h2 className="section-title" style={{ margin: 0 }}>Preview autorizado</h2>
              <Link className="outline-button" href={folderUrl(currentFolderId, q, type)}>Cerrar preview</Link>
            </div>
            <iframe className="preview-frame" src={`/api/secure-files/${previewFile.id}/preview`} title={`Preview ${previewFile.originalName}`} />
          </section>
        ) : null}

        <section className="explorer-section">
          <h2 className="section-title">Carpetas</h2>
          {folders.length === 0 ? <p className="page-description">No hay subcarpetas en esta ubicacion.</p> : null}
          <div className="file-grid">
            {folders.map((folder) => {
              const isEmpty = folder._count.files === 0 && folder._count.children === 0;
              const moveTargets = folderOptions.filter((option) => option.id !== folder.id);
              return (
                <div className="file-tile" key={folder.id}>
                  <Link className="file-tile-main" href={folderUrl(folder.id)}>
                    <Folder size={28} />
                    <span>
                      <strong>{folder.name}</strong>
                      <small>{folder._count.children} carpetas, {folder._count.files} archivos</small>
                    </span>
                  </Link>

                  {(canRenameFolder || canMoveFolder || canDeleteFolder) && folder.id !== DEFAULT_SECURE_FOLDER_ID ? (
                    <details className="tile-actions">
                      <summary>Acciones</summary>
                      {canRenameFolder ? (
                        <form action={renameSecureFolderAction} className="form-grid">
                          <input type="hidden" name="folderId" value={folder.id} />
                          <input type="hidden" name="currentFolderId" value={currentFolderId} />
                          <div className="field">
                            <label htmlFor={`rename-${folder.id}`}>Nuevo nombre</label>
                            <input id={`rename-${folder.id}`} name="name" defaultValue={folder.name} required />
                          </div>
                          <button className="outline-button" type="submit"><Pencil size={15} /> Renombrar</button>
                        </form>
                      ) : null}
                      {canMoveFolder ? (
                        <form action={moveSecureFolderAction} className="form-grid">
                          <input type="hidden" name="folderId" value={folder.id} />
                          <input type="hidden" name="currentFolderId" value={currentFolderId} />
                          <div className="field">
                            <label htmlFor={`move-folder-${folder.id}`}>Mover dentro de</label>
                            <select id={`move-folder-${folder.id}`} name="parentId" defaultValue={currentFolderId}>
                              {moveTargets.map((option) => (
                                <option key={option.id} value={option.id}>{option.path}</option>
                              ))}
                            </select>
                          </div>
                          <button className="outline-button" type="submit"><MoveRight size={15} /> Mover</button>
                        </form>
                      ) : null}
                      {canDeleteFolder && isEmpty ? (
                        <form action={deleteSecureFolderAction} className="form-grid">
                          <input type="hidden" name="folderId" value={folder.id} />
                          <input type="hidden" name="currentFolderId" value={currentFolderId} />
                          <label className="button-row" style={{ justifyContent: "flex-start" }}>
                            <input type="checkbox" name="confirmDeleteFolder" required /> Confirmo eliminar carpeta vacia.
                          </label>
                          <button className="danger-button" type="submit"><Trash2 size={15} /> Eliminar</button>
                        </form>
                      ) : null}
                      {canDeleteFolder && !isEmpty ? (
                        <p className="page-description">Solo se eliminan carpetas vacias.</p>
                      ) : null}
                    </details>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section className="explorer-section">
          <h2 className="section-title">Archivos</h2>
          {files.length === 0 ? <p className="page-description">No hay archivos que coincidan con la ubicacion y filtros actuales.</p> : null}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Archivo</th>
                  <th>Beneficiario / asunto</th>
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
                      <td>
                        <FileText size={18} /> {file.originalName}
                        <br />
                        <span className="page-description">{formatBytes(file.byteSize)}</span>
                      </td>
                      <td>
                        <strong>{file.subjectName}</strong>
                        <p className="page-description" style={{ margin: "4px 0 0" }}>{file.description ?? "Sin descripcion"}</p>
                      </td>
                      <td>{file.mimeType}</td>
                      <td>{formatDateTime(file.createdAt)}</td>
                      <td>{userLabel(usersById, file.createdByUserId)}</td>
                      <td className="hash">{truncateMiddle(file.contentHash)}</td>
                      <td>
                        <div className="button-row">
                          {canPreview && canPreviewMime(file.mimeType) ? (
                            <Link className="secondary-button" href={`${folderUrl(currentFolderId, q, type)}&preview=${file.id}`}>
                              <Eye size={15} /> Preview
                            </Link>
                          ) : null}
                          {canDownload ? <Link className="button" href={`/api/secure-files/${file.id}/download`}><Download size={15} /> Descargar</Link> : null}
                          {!canPreview && !canDownload ? <span className="page-description">Solo metadatos</span> : null}
                        </div>

                        {canMove ? (
                          <form action={moveSecureFileAction} className="button-row" style={{ marginTop: 10 }}>
                            <input type="hidden" name="fileId" value={file.id} />
                            <input type="hidden" name="currentFolderId" value={currentFolderId} />
                            <select name="folderId" defaultValue={file.folderId ?? DEFAULT_SECURE_FOLDER_ID} aria-label={`Mover ${file.originalName}`}>
                              {folderOptions.map((folder) => (
                                <option key={folder.id} value={folder.id}>{folder.path}</option>
                              ))}
                            </select>
                            <button className="outline-button" type="submit"><MoveRight size={15} /> Mover</button>
                          </form>
                        ) : null}

                        {canDeleteFile ? (
                          <details style={{ marginTop: 10 }}>
                            <summary>Eliminar</summary>
                            <form action={deleteSecureFileAction} className="form-grid" style={{ marginTop: 10 }}>
                              <input type="hidden" name="fileId" value={file.id} />
                              <input type="hidden" name="currentFolderId" value={currentFolderId} />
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
      </section>
    </>
  );
}
