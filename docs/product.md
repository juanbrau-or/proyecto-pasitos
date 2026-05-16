\# Product Definition: Pasitos Management \& Certification Platform



\## 🎯 Product Vision

Pasitos is a non-profit organization that provides various courses, workshops, and support activities. This platform digitizes and secures their administrative workflow, transitioning them from fragmented local storage to a secure cloud ecosystem, while adding verification value through public digital certificates and electronic signatures.



\## 👥 User Roles (Actors)

\- \*\*Super Admin:\*\* Full access to system configuration, user creation, and database logs.

\- \*\*Staff Administrativo:\*\* Manages student enrollments, uploads files to beneficiary profiles, and triggers certificate generation.

\- \*\*Director / Legal Representative:\*\* Reviews institutional documents and applies official electronic signatures.

\- \*\*Tercero Interesado (Public External User):\*\* Anyone scanning a QR code on a certificate to verify its authenticity.



\## 💎 Core Features \& Use Cases



\### 1. Certificate Generation \& QR Validation

\- \*\*Feature:\*\* Generate digital course completion certificates in PDF format.

\- \*\*Requirement:\*\* Each certificate must contain a unique cryptographic ID mapped to a dynamic QR code.

\- \*\*Validation:\*\* Scanning the QR redirects to a public page (`/verify/\[certificateId]`) that fetches and displays the student's name, course, and issuance date from the secure database, confirming authenticity.



\### 2. Electronic Document Signing

\- \*\*Feature:\*\* Digital signing dashboard for institutional agreements and official letters.

\- \*\*Requirement:\*\* Implement a process where the Director can view a PDF, click "Sign", and the system embeds an immutable cryptographic signature hash into the file metadata, blocking further edits.



\### 3. Secure Beneficiary Expedientes (Cloud Storage)

\- \*\*Feature:\*\* Centralized cloud vault for sensitive beneficiary profiles (medical histories, identity docs).

\- \*\*Requirement:\*\* Secure drag-and-drop file uploader that encrypts data before cloud transit. Access must be restricted via strict role permissions, and every file access action must generate a read/write log entry for security compliance.

