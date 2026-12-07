import React, { useCallback, useState } from 'react';
import { AlertCircle, FileText, UploadCloud } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface ExtractedData {
  razaoSocial?: string | null;
  cnpj?: string | null;
  chaveAcesso?: string | null;
  numeroNfe?: string | null;
  valorProdutos?: number | string | null;
  valorTotal?: number | string | null;
  valorFrete?: number | string | null;
  valorIpi?: number | string | null;
  valorDesconto?: number | string | null;
  mva?: number | string | null;
  icms?: number | string | null;
  aliquotaIcmsOrigem?: number | string | null;
  iss?: number | string | null;
}

interface SmartUploadProps {
  onDataExtracted: (dados: ExtractedData) => void;
}

export function SmartUpload({ onDataExtracted }: SmartUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  const validateAndProcessFile = async (file: File) => {
    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      setErrorStatus('Formato de arquivo nao suportado. Por favor, envie PNG, JPG ou PDF.');
      return;
    }

    setErrorStatus(
      'Leitura automatica pausada por seguranca. Preencha os dados manualmente enquanto a extracao por IA e migrada para o backend.'
    );
    onDataExtracted({});
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await validateAndProcessFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndProcessFile(e.target.files[0]);
    }
  };

  return (
    <div className="w-full">
      <div
        className={`relative flex min-h-[160px] w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed p-8 transition-all duration-300 ease-in-out ${
          isDragging
            ? 'border-blue-500 bg-blue-50 shadow-inner'
            : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100'
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => document.getElementById('magic-upload-input')?.click()}
      >
        <input
          id="magic-upload-input"
          type="file"
          accept="image/png, image/jpeg, image/jpg, application/pdf"
          className="hidden"
          onChange={handleFileInput}
        />

        <AnimatePresence mode="wait">
          <motion.div
            key="idle"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex flex-col items-center justify-center text-slate-500"
          >
            <div
              className={`mb-4 rounded-full p-4 transition-colors duration-300 ${
                isDragging ? 'bg-blue-100 text-blue-600' : 'bg-white text-slate-400 shadow-sm'
              }`}
            >
              {isDragging ? <FileText className="h-8 w-8" /> : <UploadCloud className="h-8 w-8" />}
            </div>
            <p
              className={`text-center text-base font-medium transition-colors duration-300 ${
                isDragging ? 'text-blue-600' : 'text-slate-700'
              }`}
            >
              {isDragging ? 'Solte o arquivo' : 'Extracao automatica pausada por seguranca'}
            </p>
            <p className="mt-2 max-w-sm text-center text-xs text-slate-400">
              Por enquanto, preencha os dados manualmente. A leitura por IA sera reativada pelo backend.
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {errorStatus && (
          <motion.div
            initial={{ opacity: 0, y: -10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -10, height: 0 }}
            className="mt-3 flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-600"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1">{errorStatus}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
