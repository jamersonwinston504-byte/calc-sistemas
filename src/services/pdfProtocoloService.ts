import jsPDF from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import { Obrigacao, Cliente, ModeloObrigacao, Processo, Etapa, MovimentacaoFinanceira } from '../types';
import { auth } from './firebase';

type OfficeProfile = {
  companyName?: string;
  cnpj?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  cep?: string;
  phone?: string;
  telefone?: string;
  whatsapp?: string;
  email?: string;
  logo?: string;
};

function toSentenceCase(str: string): string {
  if (!str) return '';
  const lowered = str.toLowerCase();
  return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}

function toTitleCase(str: string): string {
  if (!str) return '';
  return str.toLowerCase().split(' ').map(word =>
    word.charAt(0).toUpperCase() + word.slice(1)
  ).join(' ');
}

function parseStoredJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function getStoredOfficeProfile(): { officeData: OfficeProfile; officeLogo: string | null } {
  const uid = auth.currentUser?.uid;
  const officeData = parseStoredJson<OfficeProfile>(
    (uid && localStorage.getItem(`officeData_${uid}`)) || localStorage.getItem('officeData'),
    {}
  );
  const officeLogo =
    (uid && localStorage.getItem(`officeLogo_${uid}`)) ||
    localStorage.getItem('officeLogo') ||
    officeData.logo ||
    null;

  return { officeData, officeLogo };
}

function formatDate(value?: string) {
  if (!value) return 'não informado';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('pt-BR');
}

function formatDateTime(value?: string) {
  if (!value) return 'não informado';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR');
}

function formatCurrency(value?: number) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'não informado';
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function buildOfficeAddress(officeData: OfficeProfile) {
  return [
    officeData.logradouro,
    officeData.numero,
    officeData.bairro,
    officeData.cidade && officeData.uf ? `${officeData.cidade}/${officeData.uf}` : officeData.cidade,
    officeData.cep
  ].filter(Boolean).join(', ');
}

async function resolveImageDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;

  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return dataUrl.toLowerCase().includes('image/jpeg') || dataUrl.toLowerCase().includes('image/jpg') ? 'JPEG' : 'PNG';
}

/**
 * Gera um PDF premium de protocolo de entrega de obrigação.
 */
export const gerarProtocoloEntregaPDF = async (obrigacao: Obrigacao, nomeCliente: string) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();
  const officeName = officeData.companyName || 'Calc';
  const officeCnpj = officeData.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');

  let cursorY = 20;

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 14, 14, 18, 18, undefined, 'FAST');
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text((officeName[0] || 'C').toUpperCase(), 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(officeName, 36, 19);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('protocolo de entrega', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });
  doc.text(`EMISSÃO: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`REF: ${obrigacao.idProtocolo || 'PROT-' + new Date().getFullYear()}`, pageWidth - 14, 28, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);
  cursorY = 44;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('razão social', 14, cursorY);
  doc.text('obrigação', 14, cursorY + 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(nomeCliente || 'Cliente não informado', 14, cursorY + 5);
  doc.text(obrigacao.titulo || 'Obrigação não informada', 14, cursorY + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`responsável: ${obrigacao.responsavelNome || 'Equipe Calc'}`, 14, cursorY + 24);

  const cards = [
    {
      title: obrigacao.semMovimento ? 'status da entrega' : 'protocolo',
      value: obrigacao.semMovimento ? 'Sem Movimento' : 'Entregue',
      subtitle: obrigacao.foiReemitida ? 'Documento reemitido com acréscimos' : 'Entrega registrada no sistema',
      color: [37, 99, 235] as [number, number, number],
      background: [239, 246, 255] as [number, number, number],
      border: [191, 219, 254] as [number, number, number],
    },
    {
      title: 'competência',
      value: obrigacao.competencia || 'Não informada',
      subtitle: obrigacao.tipoDocumento ? `Tipo: ${String(obrigacao.tipoDocumento)}` : 'Documento processado',
      color: [234, 88, 12] as [number, number, number],
      background: [255, 247, 237] as [number, number, number],
      border: [253, 186, 116] as [number, number, number],
    },
    {
      title: 'vencimento',
      value: formatDate(obrigacao.dataVencimento),
      subtitle: obrigacao.concluidoEm ? `Concluído em ${formatDateTime(obrigacao.concluidoEm)}` : 'Aguardando confirmação',
      color: [29, 78, 216] as [number, number, number],
      background: [239, 246, 255] as [number, number, number],
      border: [191, 219, 254] as [number, number, number],
    }
  ];

  const cardY = cursorY + 32;
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * 2) / 3;
  cards.forEach((card, index) => {
    const x = 14 + index * (cardWidth + gap);
    doc.setFillColor(card.background[0], card.background[1], card.background[2]);
    doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
    doc.roundedRect(x, cardY, cardWidth, 22, 2.5, 2.5, 'FD');
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(card.title, x + 4, cardY + 5);
    doc.setTextColor(card.color[0], card.color[1], card.color[2]);
    doc.setFontSize(10.5);
    doc.text(card.value, x + 4, cardY + 11.5);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.text(card.subtitle, x + 4, cardY + 17, { maxWidth: cardWidth - 8 });
  });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('memória da entrega', 14, cardY + 32);

  const infoData = [
    ['código', 'descrição / parâmetro', 'valor / resultado'],
    ['CLI', 'Cliente vinculado', nomeCliente || 'Não informado'],
    ['OBR', 'Obrigação processada', obrigacao.titulo || 'Não informado'],
    ['DOC', 'Tipo do documento', obrigacao.tipoDocumento ? String(obrigacao.tipoDocumento).toUpperCase() : 'Não informado'],
    ['CMP', 'Competência', obrigacao.competencia || 'Não informada'],
    ['VEN', 'Data de vencimento', formatDate(obrigacao.dataVencimento)],
    ['CON', 'Data da conclusão', formatDateTime(obrigacao.concluidoEm)],
    ['RES', 'Responsável', obrigacao.responsavelNome || 'Equipe Calc'],
    ['VAL', 'Valor do tributo', formatCurrency(obrigacao.valorApurado)],
    ['PRT', 'Protocolo', obrigacao.idProtocolo || 'Não informado']
  ];

  if (obrigacao.infoAdicionalPortal) {
    infoData.push(['OBS', 'Observações adicionais', obrigacao.infoAdicionalPortal]);
  }

  if (obrigacao.foiReemitida) {
    infoData.push(['REM', 'Histórico da entrega', 'Reemissão com multa/juros registrada']);
  }

  autoTable(doc, {
    startY: cardY + 36,
    margin: { left: 14, right: 14 },
    head: [infoData[0]],
    body: infoData.slice(1),
    theme: 'plain',
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [148, 163, 184],
      fontSize: 7,
      fontStyle: 'bold',
      lineWidth: { bottom: 0.4 },
      lineColor: [15, 23, 42]
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontSize: 8,
      cellPadding: { top: 4, right: 3, bottom: 4, left: 3 },
      lineWidth: { bottom: 0.15 },
      lineColor: [226, 232, 240],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold', textColor: [148, 163, 184] },
      1: { cellWidth: 74 },
      2: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        data.cell.styles.halign = 'right';
      }
    }
  });

  const afterTableY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, afterTableY, pageWidth - 28, 30, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('status da entrega', 18, afterTableY + 6);

  const statusMsg = obrigacao.semMovimento
    ? `Entrega concluída sem movimento. Justificativa: ${obrigacao.justificativaSemMovimento || 'Não informada'}.`
    : obrigacao.foiReemitida
      ? 'Obrigação reemitida com atualização de valores e histórico preservado para auditoria.'
      : 'Obrigação entregue com sucesso e disponibilizada conforme configuração do portal do cliente.';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(statusMsg, 18, afterTableY + 12, { maxWidth: pageWidth - 36 });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text('Este protocolo confirma a disponibilização da obrigação no ambiente digital do cliente.', 14, pageHeight - 14);
  doc.text(officeName, pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(obrigacao.idProtocolo || 'Sem referência', pageWidth - 14, pageHeight - 14, { align: 'right' });

  // Salva o PDF
  const nomeArquivo = `Protocolo_${obrigacao.titulo.replace(/\s+/g, '_')}_${nomeCliente.replace(/\s+/g, '_')}.pdf`;
  doc.save(nomeArquivo);
};

/**
 * Gera um relatório consolidado de obrigações em PDF.
 */
export const gerarRelatorioObrigacoesPDF = async (obrigacoes: Obrigacao[], clientes: Cliente[]) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();
  const officeName = officeData.companyName || 'Calc';
  const officeCnpj = officeData.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  const drawPageShell = () => {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');
  };

  drawPageShell();
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, getImageFormat(logoDataUrl), 14, 14, 18, 18, undefined, 'FAST');
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text((officeName[0] || 'C').toUpperCase(), 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(officeName, 36, 19);
  doc.text('relatório de obrigações', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });
  doc.text(`Emissão: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Total: ${obrigacoes.length} obrigações`, pageWidth - 14, 28, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);

  const agrupadas = obrigacoes.reduce<Record<string, Obrigacao[]>>((acc, obrigacao) => {
    const departamento = obrigacao.departamentoPrincipal || 'Sem departamento';
    acc[departamento] = acc[departamento] || [];
    acc[departamento].push(obrigacao);
    return acc;
  }, {});

  let startY = 44;
  Object.entries(agrupadas)
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .forEach(([departamento, itens]) => {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(departamento, 14, startY);

      const tableData = itens.map(t => {
        const cliente = clientes.find(c => c.id === t.clienteId);
        return [
          t.titulo,
          cliente?.nome_empresa || 'N/A',
          t.dataVencimento ? new Date(t.dataVencimento + 'T00:00:00').toLocaleDateString('pt-BR') : 'N/A',
          t.prioridade,
          t.status.replace('_', ' '),
          t.responsavelNome || 'Equipe'
        ];
      });

      autoTable(doc, {
        startY: startY + 4,
        margin: { left: 14, right: 14 },
        head: [['obrigação', 'cliente', 'vencimento', 'prioridade', 'status', 'responsável']],
        body: tableData,
        theme: 'plain',
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [148, 163, 184],
          fontSize: 7,
          fontStyle: 'bold',
          lineWidth: { bottom: 0.4 },
          lineColor: [15, 23, 42]
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
          textColor: [15, 23, 42],
          fontSize: 7.5,
          cellPadding: { top: 3.2, right: 2.5, bottom: 3.2, left: 2.5 },
          lineWidth: { bottom: 0.15 },
          lineColor: [226, 232, 240],
          valign: 'middle'
        },
        columnStyles: {
          0: { cellWidth: 45, fontStyle: 'bold' },
          1: { cellWidth: 42 },
          2: { cellWidth: 24, halign: 'right' },
          3: { cellWidth: 23, halign: 'right' },
          4: { cellWidth: 23, halign: 'right' },
          5: { cellWidth: 'auto', halign: 'right' }
        },
      });

      startY = ((doc as any).lastAutoTable.finalY || startY) + 10;
      if (startY > pageHeight - 42) {
        doc.addPage();
        drawPageShell();
        startY = 20;
      }
    });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text('Relatorio agrupado por departamento conforme biblioteca de obrigacoes.', 14, pageHeight - 14);
  doc.text(officeName, pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(`Pagina 1 de ${doc.getNumberOfPages()}`, pageWidth - 14, pageHeight - 14, { align: 'right' });

  doc.save(`Relatorio_Obrigacoes_${new Date().toISOString().split('T')[0]}.pdf`);
};

export const gerarBibliotecaObrigacoesPDF = async (modelos: ModeloObrigacao[], departamentoFiltro = '') => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();
  const officeName = officeData.companyName || 'Calc';
  const officeCnpj = officeData.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;
  const itens = departamentoFiltro ? modelos.filter(m => m.departamentoPrincipal === departamentoFiltro) : modelos;

  const drawPageShell = () => {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');
  };

  drawPageShell();
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, getImageFormat(logoDataUrl), 14, 14, 18, 18, undefined, 'FAST');
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('C', 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(officeName, 36, 19);
  doc.text('biblioteca de obrigações', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });
  doc.text(`Emissão: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Total: ${itens.length} obrigações`, pageWidth - 14, 28, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);

  const agrupadas = itens.reduce<Record<string, ModeloObrigacao[]>>((acc, modelo) => {
    const departamento = modelo.departamentoPrincipal || 'Sem departamento';
    acc[departamento] = acc[departamento] || [];
    acc[departamento].push(modelo);
    return acc;
  }, {});

  let startY = 44;
  Object.entries(agrupadas)
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .forEach(([departamento, modelosDepartamento]) => {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(departamento.toUpperCase(), 14, startY);

      autoTable(doc, {
        startY: startY + 4,
        margin: { left: 14, right: 14 },
        head: [['obrigação', 'tipo', 'frequência', 'prioridade', 'regimes']],
        body: modelosDepartamento.map(m => [
          m.titulo,
          m.tipoObrigacao === 'Pagamento' ? 'Pagamento' : 'Acessória',
          (m.recorrencia || 'unica').toUpperCase(),
          (m.prioridade || 'media').toUpperCase(),
          m.regimes?.length ? m.regimes.join(', ') : 'Todos'
        ]),
        theme: 'plain',
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [148, 163, 184],
          fontSize: 7,
          fontStyle: 'bold',
          lineWidth: { bottom: 0.4 },
          lineColor: [15, 23, 42]
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
          textColor: [15, 23, 42],
          fontSize: 7.5,
          cellPadding: { top: 3.2, right: 2.5, bottom: 3.2, left: 2.5 },
          lineWidth: { bottom: 0.15 },
          lineColor: [226, 232, 240],
          valign: 'middle'
        },
        columnStyles: {
          0: { cellWidth: 58, fontStyle: 'bold' },
          1: { cellWidth: 24 },
          2: { cellWidth: 26 },
          3: { cellWidth: 24 },
          4: { cellWidth: 'auto' }
        },
      });

      startY = ((doc as any).lastAutoTable.finalY || startY) + 10;
      if (startY > pageHeight - 42) {
        doc.addPage();
        drawPageShell();
        startY = 20;
      }
    });

  if (!itens.length) {
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(10);
    doc.text('Nenhuma obrigacao encontrada para o filtro selecionado.', pageWidth / 2, 80, { align: 'center' });
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text(departamentoFiltro ? `Filtro: ${departamentoFiltro}` : 'Biblioteca completa de obrigacoes.', 14, pageHeight - 14);
  doc.text(officeName, pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(`Pagina 1 de ${doc.getNumberOfPages()}`, pageWidth - 14, pageHeight - 14, { align: 'right' });

  doc.save(`Biblioteca_Obrigacoes_${new Date().toISOString().split('T')[0]}.pdf`);
};

/**
 * Gera um PDF detalhado de um processo específico com design premium.
 */
export const gerarProcessoPDF = async (processo: Processo, cliente: Cliente, responsavelNome?: string) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();

  const officeName = (officeData.companyName || 'CALC').toUpperCase();
  const officeCnpj = officeData.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  // Background e Container
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');

  // Header
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 14, 14, 18, 18, undefined, 'FAST');
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.text((officeName[0] || 'C').toUpperCase(), 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(officeName, 36, 19);
  doc.text('relatório de processo', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });
  doc.text(`Emissão: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Ref: ${processo.id.slice(-6)}`, pageWidth - 14, 28, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);

  // Cards de Resumo
  const totalEtapas = processo.etapas?.length || 0;
  const concluidas = processo.etapas?.filter(e => e.concluido).length || 0;
  const progresso = totalEtapas ? Math.round((concluidas / totalEtapas) * 100) : 0;

  const cards = [
    {
      title: 'cliente',
      value: cliente?.nome_empresa || 'Não informado',
      subtitle: cliente?.cnpj || 'Consumidor Final',
      color: [37, 99, 235] as [number, number, number],
      background: [239, 246, 255] as [number, number, number],
      border: [191, 219, 254] as [number, number, number],
    },
    {
      title: 'progresso',
      value: `${progresso}%`,
      subtitle: `${concluidas} de ${totalEtapas} etapas concluídas`,
      color: [22, 163, 74] as [number, number, number],
      background: [240, 253, 244] as [number, number, number],
      border: [187, 247, 208] as [number, number, number],
    },
    {
      title: 'status',
      value: (processo.status === 'concluido' ? 'Concluído' : processo.status === 'suspenso' ? 'Impedido' : 'Em andamento'),
      subtitle: `Resp: ${responsavelNome || 'Equipe'}`,
      color: (processo.status === 'concluido' ? [22, 163, 74] : processo.status === 'suspenso' ? [220, 38, 38] : [234, 88, 12]) as [number, number, number],
      background: (processo.status === 'concluido' ? [240, 253, 244] : processo.status === 'suspenso' ? [254, 242, 242] : [255, 247, 237]) as [number, number, number],
      border: (processo.status === 'concluido' ? [187, 247, 208] : processo.status === 'suspenso' ? [254, 202, 202] : [253, 186, 116]) as [number, number, number],
    }
  ];

  const cardY = 44;
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * 2) / 3;
  cards.forEach((card, index) => {
    const x = 14 + index * (cardWidth + gap);
    doc.setFillColor(card.background[0], card.background[1], card.background[2]);
    doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
    doc.roundedRect(x, cardY, cardWidth, 22, 2.5, 2.5, 'FD');
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(card.title, x + 4, cardY + 5);
    doc.setTextColor(card.color[0], card.color[1], card.color[2]);
    doc.setFontSize(10);
    doc.text(card.value, x + 4, cardY + 11.5);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.text(card.subtitle, x + 4, cardY + 17, { maxWidth: cardWidth - 8 });
  });

  // Tabela de Etapas
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('estrutura e andamento do processo', 14, cardY + 32);

  const tableData = (processo.etapas || []).map((e, idx) => [
    (idx + 1).toString().padStart(2, '0'),
    e.titulo,
    e.concluido ? 'Concluído' : 'Pendente',
    e.concluidoEm ? new Date(e.concluidoEm).toLocaleDateString('pt-BR') : '-',
    e.responsavelNome || '-'
  ]);

  autoTable(doc, {
    startY: cardY + 36,
    margin: { left: 14, right: 14 },
    head: [['#', 'etapa / descrição', 'status', 'conclusão', 'responsável']],
    body: tableData as RowInput[],
    theme: 'plain',
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [148, 163, 184],
      fontSize: 7,
      fontStyle: 'bold',
      lineWidth: { bottom: 0.4 },
      lineColor: [15, 23, 42]
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontSize: 8,
      cellPadding: { top: 4, right: 3, bottom: 4, left: 3 },
      lineWidth: { bottom: 0.15 },
      lineColor: [226, 232, 240],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 10, textColor: [148, 163, 184] },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 25, halign: 'center' },
      3: { cellWidth: 25, halign: 'center' },
      4: { cellWidth: 35, halign: 'right' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        if (data.cell.text[0] === 'Concluído') {
          data.cell.styles.textColor = [22, 163, 74];
        } else {
          data.cell.styles.textColor = [234, 88, 12];
        }
      }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;
  if (processo.parecerRelatorio) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, finalY, pageWidth - 28, 20, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text('parecer final / observações', 18, finalY + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(processo.parecerRelatorio, 18, finalY + 12, { maxWidth: pageWidth - 36 });
  }

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text('Relatório detalhado do andamento de processos internos.', 14, pageHeight - 14);
  doc.text(officeName, pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(`Página 1 de 1`, pageWidth - 14, pageHeight - 14, { align: 'right' });

  doc.save(`Relatorio_Processo_${processo.titulo.replace(/\s+/g, '_')}_${cliente.nome_empresa?.replace(/\s+/g, '_') || 'Geral'}.pdf`);
};

/**
 * Gera um relatório consolidado de todos os processos em PDF.
 */
export const gerarRelatorioListaProcessosPDF = async (processos: Processo[], clientes: Cliente[]) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();

  const officeName = officeData.companyName || 'Calc';
  const officeCnpj = officeData.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  const drawPageShell = () => {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');
  };

  drawPageShell();
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, getImageFormat(logoDataUrl), 14, 14, 18, 18, undefined, 'FAST');
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.text((officeName[0] || 'C').toUpperCase(), 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(officeName, 36, 19);
  doc.text('Lista de Processos', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });
  doc.text(`Emissão: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Total: ${processos.length} processos`, pageWidth - 14, 28, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);

  const tableData = processos.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)).map(p => {
    const cliente = clientes.find(c => c.id === p.clienteId);
    const concluidas = p.etapas?.filter(e => e.concluido).length || 0;
    const total = p.etapas?.length || 0;
    const progresso = total ? Math.round((concluidas / total) * 100) : 0;

    return [
      p.titulo,
      cliente?.nome_empresa || 'N/A',
      p.categoria || 'Geral',
      `${progresso}%`,
      p.status.replace('_', ' ')
    ];
  });

  autoTable(doc, {
    startY: 44,
    margin: { left: 14, right: 14 },
    head: [['Processo', 'Cliente', 'Categoria', 'Progresso', 'Status']],
    body: tableData as RowInput[],
    theme: 'plain',
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [148, 163, 184],
      fontSize: 7,
      fontStyle: 'bold',
      lineWidth: { bottom: 0.4 },
      lineColor: [15, 23, 42]
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontSize: 7.5,
      cellPadding: { top: 3.2, right: 2.5, bottom: 3.2, left: 2.5 },
      lineWidth: { bottom: 0.15 },
      lineColor: [226, 232, 240],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 60, fontStyle: 'bold' },
      1: { cellWidth: 50 },
      2: { cellWidth: 30 },
      3: { cellWidth: 20, halign: 'center' },
      4: { cellWidth: 'auto', halign: 'right' }
    }
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text(officeName, pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(`Página 1 de ${doc.getNumberOfPages()}`, pageWidth - 14, pageHeight - 14, { align: 'right' });

  doc.save(`Relatorio_Lista_Processos_${new Date().toISOString().split('T')[0]}.pdf`);
};


const gerarRelatorioObrigacoesPDFLegacy = (obrigacoes: Obrigacao[], clientes: Cliente[]) => {
  const doc = new jsPDF('l', 'mm', 'a4'); // 'l' for landscape
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // 1. Cabeçário Premium
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('CALC', 15, 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('SISTEMAS CONTÁBEIS', 15, 23);

  doc.setFontSize(14);
  doc.text('RELATÓRIO DE OBRIGAÇÕES', pageWidth - 15, 18, { align: 'right' });
  doc.setFontSize(8);
  doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, pageWidth - 15, 23, { align: 'right' });

  // 2. Tabela de Dados
  const tableData = obrigacoes.map(t => {
    const cliente = clientes.find(c => c.id === t.clienteId);
    return [
      t.titulo,
      cliente?.nome_empresa || 'N/A',
      t.dataVencimento ? new Date(t.dataVencimento).toLocaleDateString('pt-BR') : 'N/A',
      t.prioridade.toUpperCase(),
      t.status.replace('_', ' ').toUpperCase(),
      t.responsavelNome || 'Equipe'
    ];
  });

  autoTable(doc, {
    startY: 40,
    margin: { left: 15, right: 15 },
    head: [['Obrigação', 'Cliente', 'Vencimento', 'Prioridade', 'Status', 'Responsável']],
    body: tableData,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    styles: { cellPadding: 3 }
  });

  // 3. Rodapé
  const footerY = pageHeight - 10;
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(`Página ${doc.getNumberOfPages()}`, pageWidth / 2, footerY, { align: 'center' });

  doc.save(`Relatorio_Obrigacoes_${new Date().toISOString().split('T')[0]}.pdf`);
};

/**
 * Gera um PDF da DRE (Demonstração do Resultado do Exercício) com design premium.
 */
export const gerarDREPDF = async (
  titulo: string,
  periodo: string,
  dados: {
    companyName: string;
    cnpj: string;
    dre: {
      totalReceitaBruta: number;
      receitaBruta: Record<string, number>;
      totalImpostos: number;
      impostosReceita: Record<string, number>;
      receitaLiquida: number;
      totalPessoal: number;
      despesasPessoal: Record<string, number>;
      totalOper: number;
      despesasOper: Record<string, number>;
      totalOutros: number;
      outros: Record<string, number>;
      resultadoOperacional: number;
      margemBruta: number;
      margemLiquida: number;
    };
  }
) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();

  const officeName = officeData.companyName || dados.companyName || 'CALC';
  const officeCnpj = officeData.cnpj || dados.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  // ── Background e Container ──
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');

  let cursorY = 20;

  // ── Logo e Header ──
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, getImageFormat(logoDataUrl), 14, 14, 18, 18, undefined, 'FAST');
    } catch (e) {
      console.warn('Erro ao adicionar logo:', e);
    }
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFontSize(10);
    doc.text((officeName[0] || 'C').toUpperCase(), 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(toTitleCase(officeName), 36, 19);
  doc.text('DRE — Demonstração do Resultado', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });

  doc.text(`Emissão: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Período: ${periodo}`, pageWidth - 14, 28, { align: 'right' });

  // ── Divisória ──
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);
  cursorY = 44;

  // ── Resumo Executivo (Cards) ──
  const dre = dados.dre;
  const cards = [
    {
      title: 'RECEITA BRUTA',
      value: `R$ ${dre.totalReceitaBruta.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      subtitle: 'Total de Receitas',
      color: [34, 197, 94] as [number, number, number],
      background: [240, 253, 244] as [number, number, number],
      border: [187, 247, 208] as [number, number, number],
    },
    {
      title: 'RECEITA LÍQUIDA',
      value: `R$ ${dre.receitaLiquida.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      subtitle: 'Após Impostos',
      color: [59, 130, 246] as [number, number, number],
      background: [239, 246, 255] as [number, number, number],
      border: [191, 219, 254] as [number, number, number],
    },
    {
      title: dre.resultadoOperacional >= 0 ? 'LUCRO OPERACIONAL' : 'PREJUÍZO OPERACIONAL',
      value: `R$ ${dre.resultadoOperacional.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      subtitle: `Margem: ${dre.margemLiquida.toFixed(1)}%`,
      color: (dre.resultadoOperacional >= 0 ? [34, 197, 94] : [234, 88, 12]) as [number, number, number],
      background: (dre.resultadoOperacional >= 0 ? [240, 253, 244] : [255, 247, 237]) as [number, number, number],
      border: (dre.resultadoOperacional >= 0 ? [187, 247, 208] : [253, 186, 116]) as [number, number, number],
    }
  ];

  const cardY = cursorY;
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * 2) / 3;

  cards.forEach((card, index) => {
    const x = 14 + index * (cardWidth + gap);
    doc.setFillColor(card.background[0], card.background[1], card.background[2]);
    doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
    doc.roundedRect(x, cardY, cardWidth, 22, 2.5, 2.5, 'FD');

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(card.title, x + 4, cardY + 5);

    doc.setTextColor(card.color[0], card.color[1], card.color[2]);
    doc.setFontSize(10);
    doc.text(card.value, x + 4, cardY + 11.5);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.text(card.subtitle, x + 4, cardY + 17, { maxWidth: cardWidth - 8 });
  });

  cursorY = cardY + 32;

  // ── Tabela Principal ──
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Demonstração do Resultado', 14, cursorY);

  const tableData: (string | number)[][] = [
    ['CONTA / GRUPO', 'VALOR (R$)', '% RECEITA BRUTA'],
    ['(+) RECEITA BRUTA', dre.totalReceitaBruta, 100.0],
    ...Object.entries(dre.receitaBruta).map(([k, v]) => [`   ${toTitleCase(k)}`, v, dre.totalReceitaBruta > 0 ? ((v / dre.totalReceitaBruta) * 100) : 0]),
    ['(-) IMPOSTOS SOBRE RECEITA', -dre.totalImpostos, dre.totalReceitaBruta > 0 ? ((dre.totalImpostos / dre.totalReceitaBruta) * 100) : 0],
    ...Object.entries(dre.impostosReceita || {}).map(([k, v]) => [`   ${toTitleCase(k)}`, -v, 0]),
    ['(=) RECEITA LÍQUIDA', dre.receitaLiquida, dre.totalReceitaBruta > 0 ? ((dre.receitaLiquida / dre.totalReceitaBruta) * 100) : 0],
    ['(-) DESPESAS COM PESSOAL', -dre.totalPessoal, dre.totalReceitaBruta > 0 ? ((dre.totalPessoal / dre.totalReceitaBruta) * 100) : 0],
    ...Object.entries(dre.despesasPessoal).map(([k, v]) => [`   ${toTitleCase(k)}`, -v, 0]),
    ['(-) DESPESAS OPERACIONAIS', -dre.totalOper, dre.totalReceitaBruta > 0 ? ((dre.totalOper / dre.totalReceitaBruta) * 100) : 0],
    ...Object.entries(dre.despesasOper).map(([k, v]) => [`   ${toTitleCase(k)}`, -v, 0]),
    [`(=) ${dre.resultadoOperacional >= 0 ? 'LUCRO OPERACIONAL' : 'PREJUÍZO OPERACIONAL'}`, dre.resultadoOperacional, dre.totalReceitaBruta > 0 ? ((dre.resultadoOperacional / dre.totalReceitaBruta) * 100) : 0],
  ];

  autoTable(doc, {
    startY: cursorY + 8,
    margin: { left: 14, right: 14 },
    head: [tableData[0] as string[]],
    body: tableData.slice(1).map(row =>
      row.map((cell, idx) => {
        if (typeof cell === 'number') {
          if (idx === 1) {
            return cell.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          } else {
            return cell.toFixed(1) + '%';
          }
        }
        return String(cell);
      })
    ),
    theme: 'plain',
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [148, 163, 184],
      fontSize: 7,
      fontStyle: 'bold',
      lineWidth: { bottom: 0.4 },
      lineColor: [15, 23, 42],
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontSize: 8,
      cellPadding: { top: 4, right: 3, bottom: 4, left: 3 },
      lineWidth: { bottom: 0.15 },
      lineColor: [226, 232, 240],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'left' },
      1: { halign: 'right', fontStyle: 'bold' },
      2: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === (tableData.length - 2)) {
        data.cell.styles.fillColor = [239, 246, 255];
      }
    }
  });

  const afterTableY = (doc as any).lastAutoTable.finalY + 10;

  // ── Status/Observação ──
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, afterTableY, pageWidth - 28, 25, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Análise Gerencial', 18, afterTableY + 6);

  const statusMsg =
    dre.resultadoOperacional > 0
      ? `Resultado positivo no período. Margem líquida de ${dre.margemLiquida.toFixed(1)}% alcançada.`
      : dre.resultadoOperacional === 0
        ? `Resultado equilibrado no período de ${periodo}.`
        : `Prejuízo de R$ ${Math.abs(dre.resultadoOperacional).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} no período.`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(statusMsg, 18, afterTableY + 12, { maxWidth: pageWidth - 36 });

  // ── Rodapé ──
  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text('DRE Gerencial para fins de acompanhamento e análise financeira.', 14, pageHeight - 14);
  doc.text(toSentenceCase(officeName), pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(`Página 1 de 1`, pageWidth - 14, pageHeight - 14, { align: 'right' });

  // ── Salvar ──
  const filename = `dre_${officeName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
};


/**
 * Gera um relatório consolidado de movimentações financeiras em PDF.
 */
export const gerarRelatorioMovimentacoesPDF = async (movimentacoes: MovimentacaoFinanceira[], periodoLabel: string) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();

  const officeName = officeData.companyName || 'CALC';
  const officeCnpj = officeData.cnpj || '';
  const officeAddress = buildOfficeAddress(officeData);
  const issueDate = new Date().toLocaleDateString('pt-BR');
  const issueDateTime = new Date().toLocaleString('pt-BR');
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  const drawPageShell = () => {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'F');
  };

  drawPageShell();

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', 14, 14, 18, 18, undefined, 'FAST');
    } catch (e) {
      console.warn('erro ao adicionar logo:', e);
    }
  } else {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 14, 18, 18, 3, 3, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text((officeName[0] || 'C'), 23, 25, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(officeName, 36, 19);
  doc.text('Extrato financeiro', pageWidth - 14, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  if (officeCnpj) doc.text(`CNPJ: ${officeCnpj}`, 36, 24);
  if (officeAddress) doc.text(officeAddress, 36, 28, { maxWidth: 90 });

  doc.text(`Emissão: ${issueDate}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Período: ${periodoLabel}`, pageWidth - 14, 28, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 36, pageWidth - 14, 36);

  // Totais de Resumo
  const totalReceitas = movimentacoes.filter(m => m.tipo === 'receita').reduce((s, m) => s + m.valor, 0);
  const totalDespesas = movimentacoes.filter(m => m.tipo === 'despesa').reduce((s, m) => s + m.valor, 0);
  const resultado = totalReceitas - totalDespesas;

  const cards = [
    {
      title: 'Receitas',
      value: formatCurrency(totalReceitas),
      color: [22, 163, 74] as [number, number, number],
      background: [240, 253, 244] as [number, number, number],
      border: [187, 247, 208] as [number, number, number],
    },
    {
      title: 'Despesas',
      value: formatCurrency(totalDespesas),
      color: [220, 38, 38] as [number, number, number],
      background: [254, 242, 242] as [number, number, number],
      border: [254, 202, 202] as [number, number, number],
    },
    {
      title: 'Resultado Líquido',
      value: formatCurrency(resultado),
      color: (resultado >= 0 ? [37, 99, 235] : [234, 88, 12]) as [number, number, number],
      background: (resultado >= 0 ? [239, 246, 255] : [255, 247, 237]) as [number, number, number],
      border: (resultado >= 0 ? [191, 219, 254] : [253, 186, 116]) as [number, number, number],
    }
  ];

  const cardY = 44;
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * 2) / 3;
  cards.forEach((card, index) => {
    const x = 14 + index * (cardWidth + gap);
    doc.setFillColor(card.background[0], card.background[1], card.background[2]);
    doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
    doc.roundedRect(x, cardY, cardWidth, 22, 2.5, 2.5, 'FD');
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(card.title, x + 4, cardY + 5);
    doc.setTextColor(card.color[0], card.color[1], card.color[2]);
    doc.setFontSize(10);
    doc.text(card.value, x + 4, cardY + 11.5);
  });

  const tableData = movimentacoes.map(m => [
    new Date((m.dataPagamento || m.dataVencimento) + 'T00:00:00').toLocaleDateString('pt-BR'),
    toSentenceCase(m.descricao),
    toSentenceCase(m.categoria),
    toSentenceCase(m.centroCusto || '-'),
    (m.tipo === 'receita' ? '+' : '-') + ' R$ ' + m.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
    (m.status || 'pendente').toUpperCase()
  ]);

  autoTable(doc, {
    startY: 70,
    margin: { left: 14, right: 14 },
    head: [['DATA', 'DESCRIÇÃO', 'CATEGORIA', 'CENTRO', 'VALOR', 'STATUS']],
    body: tableData,
    theme: 'plain',
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [148, 163, 184],
      fontSize: 7,
      fontStyle: 'bold',
      lineWidth: { bottom: 0.4 },
      lineColor: [15, 23, 42]
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontSize: 7.5,
      cellPadding: { top: 3.2, right: 2.5, bottom: 3.2, left: 2.5 },
      lineWidth: { bottom: 0.15 },
      lineColor: [226, 232, 240],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 35 },
      3: { cellWidth: 25 },
      4: { cellWidth: 32, halign: 'right' },
      5: { cellWidth: 22, halign: 'right' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        if (data.cell.text[0].startsWith('+')) {
          data.cell.styles.textColor = [22, 163, 74];
        } else {
          data.cell.styles.textColor = [220, 38, 38];
        }
      }
      if (data.section === 'body' && data.column.index === 5) {
        const txt = data.cell.text[0].toUpperCase();
        if (txt === 'PAGO') {
          data.cell.styles.textColor = [22, 163, 74];
        } else {
          data.cell.styles.textColor = [234, 88, 12];
        }
      }
    }
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 24, pageWidth - 14, pageHeight - 24);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Documento gerado eletronicamente em ${issueDateTime}`, 14, pageHeight - 18);
  doc.text(officeName, pageWidth - 14, pageHeight - 18, { align: 'right' });
  doc.text(`Página 1 de ${doc.getNumberOfPages()}`, pageWidth - 14, pageHeight - 14, { align: 'right' });

  doc.save(`Extrato_Financeiro_${new Date().toISOString().split('T')[0]}.pdf`);
};
