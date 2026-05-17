import { CertificatesDashboard } from "@/components/features/certificates/certificates-dashboard";
import { requireSession } from "@/lib/auth";
import { certificatesRepository } from "@/lib/db/repositories";

export default async function CertificatesPage() {
  await requireSession(["ADMIN", "STAFF"]);
  const certificates = (await certificatesRepository.findMany()).toReversed();

  return <CertificatesDashboard certificates={certificates} />;
}
