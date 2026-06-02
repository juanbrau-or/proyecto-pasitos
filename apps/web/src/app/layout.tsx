import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pasitos Plataforma Interna",
  description: "Certificados, firma digital, expedientes cifrados y auditoría para Pasitos.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
