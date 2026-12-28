import { useState } from 'react';
import { MISSING_DOCUMENT_MESSAGE, type SignupDocumentKind, type SignupDocuments } from '@/services/psychologist.service';

export const SIGNUP_DOCUMENTS: { kind: SignupDocumentKind; label: string }[] = [
  { kind: 'crp', label: 'Documento do CRP' },
  { kind: 'identity', label: 'Identidade (RG) ou CNH' },
];

/** Os dois anexos obrigatórios do cadastro do psicólogo e o erro de cada campo. */
export const useSignupDocuments = () => {
  const [documents, setDocuments] = useState<Partial<SignupDocuments>>({});
  const [documentErrors, setDocumentErrors] = useState<Partial<Record<SignupDocumentKind, string>>>({});

  const setDocumentError = (kind: SignupDocumentKind, error: string | null) =>
    setDocumentErrors((prev) => ({ ...prev, [kind]: error ?? undefined }));

  const handleDocumentChange = (kind: SignupDocumentKind, file: File | null, error: string | null) => {
    setDocuments((prev) => ({ ...prev, [kind]: file ?? undefined }));
    setDocumentError(kind, error);
  };

  /** Marca em vermelho cada anexo que falta; true quando os dois estão escolhidos. */
  const checkDocuments = (): boolean => {
    const missing = SIGNUP_DOCUMENTS.filter(({ kind }) => !documents[kind]);
    missing.forEach(({ kind }) => setDocumentError(kind, documentErrors[kind] ?? MISSING_DOCUMENT_MESSAGE[kind]));
    return missing.length === 0;
  };

  return { documents, documentErrors, handleDocumentChange, setDocumentError, checkDocuments };
};
