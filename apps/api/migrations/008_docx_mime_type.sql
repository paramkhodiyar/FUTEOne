-- 008_docx_mime_type.sql
-- Allow Word (.docx) MIME type alongside plain text and PDF uploads.

ALTER TABLE document_versions
  DROP CONSTRAINT IF EXISTS document_versions_mime_type_check;

ALTER TABLE document_versions
  ADD CONSTRAINT document_versions_mime_type_check
  CHECK (
    mime_type IN (
      'text/plain',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
  );
