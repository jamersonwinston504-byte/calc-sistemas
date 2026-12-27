import React, { useState, useEffect } from 'react';
import PageHelp from '../components/PageHelp';
import { 
  Search, ArrowLeft, Filter, ListFilter, Printer, Download, 
  Trash2, ExternalLink, Pencil, FolderOpen, Eye
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from '../services/firebase';
import { 
  collection, query, where, onSnapshot, doc, deleteDoc 
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { SimulationHistoryItem, ReportData, Page } from '../types';

interface ReportsPageProps {
  onNavigate: (page: Page, data?: ReportData) => void;
  onEdit: (report: SimulationHistoryItem) => void;
  onView: (report: SimulationHistoryItem) => void;
  history: SimulationHistoryItem[];
  setHistory: React.Dispatch<React.SetStateAction<SimulationHistoryItem[]>>;
  embedded?: boolean;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ 
  onNavigate, onEdit, onView, history, setHistory, embedded = false
}) => {
  const { planStatus, currentUser, userData } = useAuth();
  const retentionDays = planStatus === 'escritorio' ? 365 : 90;
  const [simulacoes, setSimulacoes] = useState<SimulationHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) {
      setSimulacoes([]);
      setLoading(false);
      return;
    }

    const effectiveUserId = userData?.officeId || currentUser?.uid || firebaseUser.uid;

    const q = query(
      collection(db, 'simulacoes'),
      where('userId', '==', effectiveUserId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchCalculos: SimulationHistoryItem[] = snapshot.docs.map((doc) => {
        const data = doc.data();

        let dataLegivel = '';
        if (data.data && data.data.toDate) {
          const dateObj = data.data.toDate();
          dataLegivel = `${dateObj.toLocaleDateString('pt-BR')} às ${dateObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
        } else {
          dataLegivel = new Date().toLocaleString('pt-BR');
        }

        let detalhesRaw = data.detalhesCalculo || data.result || null;
        if (detalhesRaw && Array.isArray(detalhesRaw.tableRows)) {
           detalhesRaw.tableRows = detalhesRaw.tableRows.map((row: any) =>
             (row && typeof row === 'object' && ('cols' in row || row.isWrappedArray)) ? row.cols : row
           );
         }

        return {
          id: doc.id,
          date: dataLegivel,
          client: data.cliente || 'Simulação Avulsa',
          type: data.tipoCalculo || 'Calculadora',
          module: data.modulo || 'fiscal',
          status: 'Finalizado',
          value: data.resultados?.valorSt || data.resultados?.totalNfe || data.resultados?.total || 0,
          calculatorId: data.calculatorId === 'simples' ? 'simples-nacional' : (data.calculatorId || 'icms-st'),
          action: data.action || 'Simulação Consultada',
          detalhesCalculo: detalhesRaw,
          inputData: data.inputData || data.parametros || null,
          rawData: data.data,
          _ts: data.data?.toMillis ? data.data.toMillis() : 0,
        };
      }) as SimulationHistoryItem[];
      
      // Sort and filter
      const sortedResult = (fetchCalculos as any[]).sort((a, b) => b._ts - a._ts)
        .filter((item: any) => {
          if (item._ts === 0) return true;
          const cutoff = new Date();
          cutoff.setDate(cutoff.getDate() - retentionDays);
          return item._ts >= cutoff.getTime();
        });

      setSimulacoes(sortedResult);
      setLoading(false);
    }, (error) => {
      console.error("Erro ao buscar simulações:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [retentionDays, currentUser?.uid, userData?.officeId]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'pessoal' | 'fiscal' | 'gestao'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [currentPageIndex, setCurrentPageIndex] = useState(1);
  const [rangeType, setRangeType] = useState('Últimos 30 dias');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos os Status');

  const [appliedFilters, setAppliedFilters] = useState({
    range: 'Últimos 30 dias',
    start: '',
    end: '',
    status: 'Todos os Status'
  });

  const ITEMS_PER_PAGE = 5;

  const parseDate = (dateStr: string) => {
    const datePart = dateStr.includes(' às ') ? dateStr.split(' às ')[0] : dateStr;
    const [day, month, year] = datePart.split('/').map(Number);
    return new Date(year, month - 1, day);
  };

  const filteredReports = simulacoes.filter(r => {
    const matchesSearch = r.client.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesModule = filterType === 'all' || r.module === filterType;
    const matchesStatus = appliedFilters.status === 'Todos os Status' || r.status === appliedFilters.status;

    let matchesDate = true;
    const reportDate = parseDate(r.date);
    const today = new Date();

    if (appliedFilters.range === 'Últimos 30 dias') {
      const thirtyDaysAgo = new Date(today);
      thirtyDaysAgo.setDate(today.getDate() - 30);
      matchesDate = reportDate >= thirtyDaysAgo;
    } else if (appliedFilters.range === 'Últimos 90 dias') {
      const ninetyDaysAgo = new Date(today);
      ninetyDaysAgo.setDate(today.getDate() - 90);
      matchesDate = reportDate >= ninetyDaysAgo;
    } else if (appliedFilters.range === 'Este Ano (2026)') {
      matchesDate = reportDate.getFullYear() === 2026;
    } else if (appliedFilters.range === 'Personalizado' && appliedFilters.start && appliedFilters.end) {
      const start = new Date(appliedFilters.start);
      const end = new Date(appliedFilters.end);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      matchesDate = reportDate >= start && reportDate <= end;
    }

    return matchesSearch && matchesModule && matchesStatus && matchesDate;
  });

  const totalPages = Math.ceil(filteredReports.length / ITEMS_PER_PAGE);
  const paginatedReports = filteredReports.slice((currentPageIndex - 1) * ITEMS_PER_PAGE, currentPageIndex * ITEMS_PER_PAGE);

  const handleApplyFilters = () => {
    setAppliedFilters({
      range: rangeType,
      start: startDate,
      end: endDate,
      status: statusFilter
    });
    setCurrentPageIndex(1);
    setShowFilters(false);
  };

  const handleClearFilters = () => {
    const defaultFilters = {
      range: 'Últimos 30 dias',
      start: '',
      end: '',
      status: 'Todos os Status'
    };
    setRangeType(defaultFilters.range);
    setStartDate(defaultFilters.start);
    setEndDate(defaultFilters.end);
    setStatusFilter(defaultFilters.status);
    setAppliedFilters(defaultFilters);
    setSearchTerm('');
    setFilterType('all');
    setCurrentPageIndex(1);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === paginatedReports.length && paginatedReports.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedReports.map(r => r.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este relatório?')) {
      try {
        await deleteDoc(doc(db, 'simulacoes', id));
        setHistory(prev => prev.filter(r => r.id !== id));
        setSelectedIds(prev => prev.filter(i => i !== id));
      } catch (error) {
        console.error("Erro ao excluir relatório:", error);
      }
    }
  };

  const handleBulkDelete = async () => {
    if (confirm(`Tem certeza que deseja excluir ${selectedIds.length} relatórios permanentemente?`)) {
      try {
        await Promise.all(selectedIds.map(id => deleteDoc(doc(db, 'simulacoes', id))));
        setHistory(prev => prev.filter(r => !selectedIds.includes(r.id)));
        setSelectedIds([]);
      } catch (error) {
        console.error("Erro ao excluir relatórios em lote:", error);
      }
    }
  };

  const handlePrintSelected = () => {
    const selectedReports = simulacoes.filter(r => selectedIds.includes(r.id));
    if (selectedReports.length === 0) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const storedOfficeData = (() => {
      try { const s = localStorage.getItem('officeData'); return s ? JSON.parse(s) : null; } catch { return null; }
    })();
    const storedOfficeLogo = localStorage.getItem('officeLogo');
    const safeOD = storedOfficeData || { companyName: 'CALC', cnpj: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

    const esc = (s: string | undefined | null) => {
      if (!s) return '';
      return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    };

    const fmtVal = (valor: any, tipo?: string): string => {
      if (valor === undefined || valor === null || valor === '') return '-';
      let num: number;
      if (typeof valor === 'string') {
        const stripped = String(valor).replace(/^R\$\s*/i, '').trim();
        if (/[a-zA-Z%\/]/.test(stripped)) return String(valor);
        const normalized = stripped.replace(/\./g, '').replace(',', '.');
        num = parseFloat(normalized);
        if (isNaN(num)) return String(valor);
      } else {
        num = valor;
      }
      if (isNaN(num)) return String(valor);
      switch (tipo) {
        case 'dias': return `${num} Dias`;
        case 'percentual': return `${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
        case 'indice': return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
        case 'numero': return num.toString();
        case 'moeda': default: return `R$ ${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
    };

    const cardColors: Record<string, { bg: string; border: string; label: string; value: string; sub: string }> = {
      green: { bg: '#ecfdf5', border: '#d1fae5', label: '#059669', value: '#047857', sub: '#10b981' },
      red: { bg: '#fff1f2', border: '#ffe4e6', label: '#e11d48', value: '#be123c', sub: '#f43f5e' },
      blue: { bg: '#eff6ff', border: '#dbeafe', label: '#2563eb', value: '#1d4ed8', sub: '#3b82f6' },
      orange: { bg: '#fff7ed', border: '#fed7aa', label: '#ea580c', value: '#c2410c', sub: '#f97316' },
      neutral: { bg: '#f8fafc', border: '#e2e8f0', label: '#64748b', value: '#1e293b', sub: '#94a3b8' },
    };

    const isMonetaryCol = (header: string) => header.includes('R$') || header.toLowerCase().includes('valor');

    const generateReportHTML = (report: any, idx: number, total: number): string => {
      const data: ReportData = report.detalhesCalculo ?? {
        title: report.type,
        date: report.date,
        company: { name: report.client, cnpj: '' },
        summary: { proventos: report.value, descontos: 0, saldo: report.value },
        items: [],
        module: report.module,
        reference: report.id,
        notes: 'Memória de cálculo detalhada indisponível para esta simulação.',
      };

      const sCards = data.resumoCards ?? data.summaryCards ?? [
        { title: 'Proventos Totais', value: data.summary?.proventos ?? 0, formatType: 'moeda' as const, subtitle: 'Créditos', colorType: 'green' as const, icon: 'trending_up' },
        { title: 'Descontos Totais', value: data.summary?.descontos ?? 0, formatType: 'moeda' as const, subtitle: 'Débitos', colorType: 'red' as const, icon: 'trending_down' },
        { title: 'Saldo Líquido', value: data.summary?.saldo ?? 0, formatType: 'moeda' as const, subtitle: 'A Receber', colorType: 'blue' as const, icon: 'payments' },
      ];

      const tTitle = data.tableTitle ?? 'MEMÓRIA DE CÁLCULO';
      let defaultHeaders = ['Código', 'Descrição da Verba', 'Proventos (R$)', 'Descontos (R$)'];
      if (data.module === 'gestao' || data.module === 'fiscal') {
        defaultHeaders = ['Código', 'Descrição / Parâmetro', 'Valor / Resultado'];
      }
      const tHeaders = data.tableHeaders ?? defaultHeaders;

      let tRowsRaw: any[] = data.tableRows ?? (data.items ?? []).map((item: any) => {
        if (data.module === 'gestao' || data.module === 'fiscal') {
          const v = item.resultado ?? item.proventos ?? item.descontos ?? '';
          return [item.code, item.description, { valor: v, format: item.formatType }];
        }
        return [
          item.code,
          item.description,
          { valor: item.proventos ?? '', format: item.formatType || 'moeda' },
          { valor: item.descontos ?? '', format: item.formatType || 'moeda' },
        ];
      });
      const tRows: any[][] = tRowsRaw.map((row: any) => (row && typeof row === 'object' && 'cols' in row) ? row.cols : row);

      const logoHTML = storedOfficeLogo
        ? `<img src="${storedOfficeLogo}" style="width:80px;height:80px;object-fit:contain;" />`
        : `<div style="font-size:28px;font-weight:900;color:#2563eb;letter-spacing:-0.025em;">CALC</div>`;

      const addressParts = [safeOD.logradouro, safeOD.numero, safeOD.bairro, safeOD.cidade ? `${safeOD.cidade}/${safeOD.uf}` : ''].filter(Boolean);

      let dataSectionHTML = `
        <div style="display:grid;grid-template-columns:repeat(${[true, !!data.employee, !!data.invoice].filter(Boolean).length},1fr);gap:32px;border-top:1px solid #f1f5f9;border-bottom:1px solid #f1f5f9;padding:16px 0;margin-bottom:24px;">
          <div>
            <p class="label">Razão Social</p>
            <p class="val">${esc(data.company.name)}</p>
            ${data.company.cnpj ? `<p class="label" style="margin-top:4px;">CNPJ</p><p class="val">${esc(data.company.cnpj)}</p>` : ''}
          </div>`;
      if (data.employee) {
        dataSectionHTML += `
          <div>
            <p class="label">Funcionário</p>
            <p class="val">${esc(data.employee.name) || 'Não Informado'}</p>
            <div style="display:flex;gap:48px;margin-top:4px;">
              ${data.employee.cpf ? `<div><p class="label">CPF</p><p class="val">${esc(data.employee.cpf)}</p></div>` : ''}
              ${data.employee.role ? `<div><p class="label">Cargo</p><p class="val">${esc(data.employee.role)}</p></div>` : ''}
            </div>
          </div>`;
      }
      if (data.invoice) {
        dataSectionHTML += `
          <div>
            <p class="label">Documento Fiscal</p>
            <p class="val">${data.invoice.number ? `NF-e Nº ${esc(data.invoice.number)}` : 'Nº Não Informado'}</p>
            ${data.invoice.accessKey ? `<p class="label" style="margin-top:4px;">Chave de Acesso</p><p class="val" style="word-break:break-all;font-size:11px;">${esc(data.invoice.accessKey)}</p>` : ''}
          </div>`;
      }
      dataSectionHTML += `</div>`;

      const cardsHTML = sCards.map(card => {
        const c = cardColors[card.colorType] || cardColors.neutral;
        return `
          <div style="background:${c.bg};padding:16px;border-radius:12px;border:1px solid ${c.border};">
            <p style="font-size:10px;font-weight:700;color:${c.label};letter-spacing:0.05em;margin:0 0 4px 0;">${esc(card.title)}</p>
            <p style="font-size:20px;font-weight:900;color:${c.value};margin:0;">${fmtVal(card.value, card.formatType)}</p>
            ${card.subtitle ? `<p style="font-size:10px;font-weight:700;color:${c.sub};letter-spacing:0.05em;margin:4px 0 0 0;">${esc(card.subtitle)}</p>` : ''}
          </div>`;
      }).join('');

      const thsHTML = tHeaders.map((h, i) =>
        `<th style="padding:12px 8px;font-size:10px;font-weight:700;color:#94a3b8;letter-spacing:0.05em;border-bottom:2px solid #0f172a;${i >= 2 || isMonetaryCol(h) ? 'text-align:right;' : 'text-align:left;'}">${esc(h)}</th>`
      ).join('');

      const rowsHTML = tRows.length > 0 ? tRows.map(row =>
        `<tr>${row.map((cell: any, colIdx: number) => {
          let cellValue = cell;
          let cellFormat: string | undefined;
          if (typeof cell === 'object' && cell !== null && 'valor' in cell) {
            cellValue = cell.valor;
            cellFormat = cell.format;
          }

          const isMon = colIdx >= 2 || isMonetaryCol(tHeaders[colIdx] ?? '');
          let color = '#334155';
          if (data.module !== 'gestao' && data.module !== 'fiscal') {
            const hdr = (tHeaders[colIdx] ?? '').toLowerCase();
            if (hdr.includes('desconto') || hdr.includes('débito')) color = '#e11d48';
            else if (hdr.includes('provento') || hdr.includes('crédito')) color = '#059669';
          }
          if (colIdx === 0) color = '#94a3b8';

          return `<td style="padding:16px 8px;font-size:11px;font-weight:700;border-bottom:1px solid #f1f5f9;${isMon ? 'text-align:right;' : ''}color:${color};">${fmtVal(cellValue, cellFormat)}</td>`;
        }).join('')}</tr>`
      ).join('') : `<tr><td colspan="${tHeaders.length}" style="padding:16px 8px;font-size:11px;color:#94a3b8;text-align:center;">Nenhum item de cálculo disponível</td></tr>`;

      let footerCardsHTML = '';
      if (data.customFooterCards && data.customFooterCards.length > 0) {
        footerCardsHTML = `
          <div style="margin-bottom:24px;">
            <p style="font-size:14px;font-weight:900;color:#0f172a;letter-spacing:0.05em;margin-bottom:16px;">Direitos e Previsões Pós-Rescisão</p>
            <div style="display:grid;grid-template-columns:repeat(${data.customFooterCards.length},1fr);gap:16px;">
              ${data.customFooterCards.map(card => {
                const c = cardColors[card.colorType] || cardColors.neutral;
                return `
                  <div style="background:${c.bg};padding:16px;border-radius:12px;border:1px solid ${c.border};">
                    <p style="font-size:10px;font-weight:700;color:${c.label};letter-spacing:0.05em;margin:0 0 4px 0;">${esc(card.title)}</p>
                    <p style="font-size:20px;font-weight:900;color:${c.value};margin:0;">${typeof card.value === 'number' ? `R$ ${card.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : esc(String(card.value))}</p>
                    ${card.subtitle ? `<p style="font-size:10px;font-weight:700;color:${c.sub};letter-spacing:0.05em;margin:4px 0 0 0;">${esc(card.subtitle)}</p>` : ''}
                  </div>`;
              }).join('')}
            </div>
          </div>`;
      }

      const notesHTML = data.notes ? `
        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:16px;margin-bottom:24px;">
          <p style="font-size:10px;font-weight:900;color:#b45309;letter-spacing:0.05em;margin:0 0 8px 0;">Observações Importantes</p>
          <p style="font-size:11px;font-weight:500;color:#92400e;line-height:1.6;margin:0;">${esc(data.notes)}</p>
        </div>` : '';

      const pageBreak = idx < total - 1 ? 'page-break-after:always;' : '';

      return `
        <div class="report" style="${pageBreak}padding:32px 40px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;">
            <div style="display:flex;align-items:center;gap:16px;">
              ${logoHTML}
              <div>
                <p style="font-size:20px;font-weight:900;letter-spacing:-0.025em;color:#0f172a;margin:0;">${esc(safeOD.companyName ? safeOD.companyName.toUpperCase() : 'CALC')}</p>
                ${safeOD.cnpj ? `<p style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.05em;margin:4px 0 0 0;">CNPJ: ${esc(safeOD.cnpj)}</p>` : ''}
                ${addressParts.length > 0 ? `<p style="font-size:9px;font-weight:700;color:#94a3b8;letter-spacing:0.05em;margin:2px 0 0 0;">${esc(addressParts.join(', '))}</p>` : ''}
              </div>
            </div>
            <div style="text-align:right;">
              <p style="font-size:18px;font-weight:900;color:#0f172a;letter-spacing:-0.01em;margin:0;">${esc(data.title)}</p>
              <p style="font-size:10px;font-weight:700;color:#94a3b8;letter-spacing:0.05em;margin:4px 0 0 0;">Emissão: ${esc(data.date)}</p>
              ${data.reference ? `<p style="font-size:9px;font-weight:700;color:#cbd5e1;letter-spacing:0.05em;margin:2px 0 0 0;">Ref: ${esc(data.reference)}</p>` : ''}
            </div>
          </div>
          ${dataSectionHTML}
          <div style="display:grid;grid-template-columns:repeat(${sCards.length},1fr);gap:16px;margin-bottom:24px;">
            ${cardsHTML}
          </div>
          <div style="margin-bottom:24px;">
            <p style="font-size:14px;font-weight:900;color:#0f172a;letter-spacing:0.05em;margin-bottom:16px;">${esc(tTitle)}</p>
            <table style="width:100%;border-collapse:collapse;">
              <thead><tr>${thsHTML}</tr></thead>
              <tbody>${rowsHTML}</tbody>
            </table>
          </div>
          ${footerCardsHTML}
          ${notesHTML}
          <div style="margin-top:24px;padding-top:16px;border-top:1px solid #f1f5f9;">
            <p style="font-size:10px;color:#94a3b8;text-align:center;line-height:1.6;margin:0;">
              Este documento é um relatório gerencial e simulador de cálculos. Não substitui as declarações oficiais exigidas pelos órgãos governamentais. Os dados contidos baseiam-se nas informações fornecidas no momento da simulação.
            </p>
          </div>
          <div style="margin-top:16px;padding-top:12px;border-top:1px solid #f1f5f9;display:flex;justify-content:space-between;font-size:8px;font-weight:700;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.2em;">
            <p style="margin:0;">Sistema Calc</p>
            <div style="display:flex;gap:32px;">
              <p style="margin:0;">Ref: ${esc(data.reference || `CALC-${new Date().getFullYear()}`)}</p>
              <p style="margin:0;">Página ${idx + 1} de ${total}</p>
            </div>
          </div>
        </div>`;
    };

    const reportsHTML = selectedReports.map((r, i) => generateReportHTML(r, i, selectedReports.length)).join('');

    const html = `<html><head><title>Relatórios - CALC</title>
      <style>
        @page { margin: 15mm; size: A4; }
        * { box-sizing: border-box; }
        body { font-family: 'Inter', system-ui, sans-serif; color: #1e293b; margin: 0; padding: 0; }
        .label { font-size: 10px; font-weight: 700; color: #94a3b8; margin: 0; }
        .val { font-size: 12px; font-weight: 700; color: #0f172a; margin: 2px 0 0 0; }
        @media print { .report { padding: 0 !important; } }
      </style></head><body>${reportsHTML}
      <script>window.onload = () => { setTimeout(() => { window.print(); }, 500); };</script>
      </body></html>`;
    
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handleExportCSV = () => {
    const selectedReports = simulacoes.filter(r => selectedIds.includes(r.id));
    if (selectedReports.length === 0) return;
    const headers = ['ID', 'Cliente', 'Modulo', 'Tipo', 'Data', 'Valor_BRL'];
    const csvRows = selectedReports.map(r => [
      r.id, r.client, r.module, r.type, r.date.replace(/ às .*/, ''), r.value.toFixed(2).replace('.', ',')
    ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(';'));
    const csvContent = '\ufeff' + [headers.join(';'), ...csvRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `relatorios_calc_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getModuleBadge = (modulo: string) => {
    switch (modulo) {
      case 'pessoal': return <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-red-50 text-red-600 ring-1 ring-red-100">Pessoal</span>;
      case 'fiscal': return <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">Fiscal</span>;
      case 'gestao': return <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-violet-50 text-violet-600 ring-1 ring-violet-100">Gestão</span>;
      default: return <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-500 ring-1 ring-slate-200">{modulo}</span>;
    }
  };

  return (
    <div className={embedded ? 'space-y-5 pb-4' : 'max-w-7xl mx-auto space-y-5 pb-8'}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          {!embedded && (
            <div className="flex items-center gap-2"><h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Central de relatórios</h2><PageHelp title="Central de relatórios" description="Reúne relatórios operacionais e gerenciais para acompanhar clientes, obrigações, processos e desempenho do escritório." items={["Escolha o relatório conforme a análise desejada.", "Use filtros antes de gerar ou exportar o resultado.", "Os dados refletem as informações registradas nos módulos do Calc."]} /></div>
          )}
          <p className={`text-[var(--m3-on-surface-variant)] text-[13px] ${embedded ? '' : 'mt-0.5'}`}>
            Gerencie e visualize todo o histórico de cálculos do sistema.{' '}
            <span className="text-[var(--m3-primary)] font-semibold tabular-nums">
              Retenção: {retentionDays} dias{planStatus !== 'escritorio' ? ' · Plano Escritório amplia para 365 dias' : ''}.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative group flex-1 sm:flex-none">
            <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[var(--m3-on-surface-variant)]">
              <Search size={15} />
            </div>
            <input
              type="text"
              placeholder="Buscar relatórios..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="m3-input-pill pl-10 pr-4 py-2 text-xs w-full sm:w-64"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[var(--m3-surface-low)] rounded-full">
            {(['all', 'pessoal', 'fiscal', 'gestao'] as const).map(v => (
              <button
                key={v}
                type="button"
                onClick={() => { setFilterType(v); setCurrentPageIndex(1); }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${filterType === v ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)]'}`}
              >
                {v === 'all' ? 'Todos' : v === 'pessoal' ? 'Pessoal' : v === 'fiscal' ? 'Fiscal' : 'Gestão'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-label="Filtros avançados"
            className={`p-2.5 rounded-full transition-colors ${showFilters ? 'bg-[var(--m3-primary)] text-white' : 'bg-white text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] shadow-[0_1px_3px_rgba(15,23,42,0.04)]'}`}
          >
            <Filter size={16} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showFilters && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <ListFilter size={16} className="text-[var(--m3-primary)]" />
              <h3 className="text-xs font-semibold text-[var(--m3-on-surface)]">Filtros avançados</h3>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex-1 min-w-[200px] space-y-1.5">
                <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Período</label>
                <select value={rangeType} onChange={(e) => setRangeType(e.target.value)} className="w-full bg-[#F0F4F9] border-0 rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:bg-white focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all">
                  <option>Últimos 30 dias</option><option>Últimos 90 dias</option><option>Este Ano (2026)</option><option>Personalizado</option>
                </select>
              </div>
              {rangeType === 'Personalizado' && (
                <>
                  <div className="flex-1 min-w-[150px] space-y-1.5">
                    <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Data Inicial</label>
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full bg-[#F0F4F9] border-0 rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:bg-white focus:ring-2 focus:ring-[var(--m3-primary-container)] tabular-nums" />
                  </div>
                  <div className="flex-1 min-w-[150px] space-y-1.5">
                    <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Data Final</label>
                    <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full bg-[#F0F4F9] border-0 rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:bg-white focus:ring-2 focus:ring-[var(--m3-primary-container)] tabular-nums" />
                  </div>
                </>
              )}
              <div className="flex-1 min-w-[200px] space-y-1.5">
                <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Status</label>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full bg-[#F0F4F9] border-0 rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:bg-white focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all">
                  <option>Todos os Status</option><option>Finalizado</option><option>Rascunho</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={handleClearFilters} className="m3-btn-outlined h-9 px-4 text-xs">Limpar</button>
                <button type="button" onClick={handleApplyFilters} className="m3-btn-filled h-9 px-5 text-xs">Aplicar filtros</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl overflow-hidden">
        <AnimatePresence>
          {selectedIds.length > 0 && (
            <motion.div initial={{ y: -50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -50, opacity: 0 }} className="absolute top-0 left-0 right-0 z-20 bg-[var(--m3-primary)] text-white px-6 py-3.5 flex items-center justify-between shadow-lg">
              <div className="flex items-center gap-4">
                <span className="text-xs font-semibold tabular-nums">{selectedIds.length} itens selecionados</span>
                <div className="h-4 w-px bg-white/20"></div>
                <button type="button" onClick={handlePrintSelected} className="flex items-center gap-2 hover:bg-white/10 px-3 py-1.5 rounded-full transition-colors text-xs font-semibold"><Printer size={15} /> Imprimir</button>
                <button type="button" onClick={handleExportCSV} className="flex items-center gap-2 hover:bg-white/10 px-3 py-1.5 rounded-full transition-colors text-xs font-semibold"><Download size={15} /> CSV</button>
              </div>
              <button type="button" onClick={handleBulkDelete} className="flex items-center gap-2 bg-rose-500 hover:bg-rose-600 px-4 py-1.5 rounded-full transition-colors text-xs font-semibold"><Trash2 size={15} /> Excluir permanentemente</button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="overflow-x-auto min-h-[400px]">
          {loading ? (
             <div className="flex flex-col py-12 px-8">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="animate-pulse bg-[#F0F4F9] rounded-xl h-12 w-full mb-3"></div>
              ))}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFD] border-b border-[#eef2f6]">
                  <th className="pl-6 pr-3 py-3.5 w-10 text-center"><input type="checkbox" className="size-4 rounded border-2 border-slate-300 accent-[var(--m3-primary)] cursor-pointer" checked={selectedIds.length === paginatedReports.length && paginatedReports.length > 0} onChange={toggleSelectAll} /></th>
                  <th className="px-4 py-3.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)]">ID</th>
                  <th className="px-4 py-3.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)]">Cliente / Empresa</th>
                  <th className="px-4 py-3.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)] text-center">Módulo &amp; Tipo</th>
                  <th className="px-4 py-3.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)] text-center">Data</th>
                  <th className="px-4 py-3.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)] text-right">Valor</th>
                  <th className="pl-4 pr-6 py-3.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)] text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {paginatedReports.map((report) => (
                  <tr key={report.id} className={`group transition-all duration-300 hover:bg-blue-50/30 ${selectedIds.includes(report.id) ? 'bg-blue-50/50' : ''}`}>
                    <td className="pl-6 pr-3 py-3 text-center"><input type="checkbox" className="size-4 rounded border-2 border-slate-300 text-blue-600 cursor-pointer" checked={selectedIds.includes(report.id)} onChange={() => toggleSelect(report.id)} /></td>
                    <td className="px-4 py-3"><span className="text-[11px] font-semibold tabular-nums text-[var(--m3-on-surface-variant)] bg-[#F0F4F9] px-2.5 py-1 rounded-full">{report.id}</span></td>
                    <td className="px-4 py-3"><div className="flex flex-col"><span className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{report.client}</span><span className="text-[10px] text-slate-400 font-medium mt-0.5">{report.calculatorId}</span></div></td>
                    <td className="px-4 py-3 text-center"><div className="flex flex-col items-center gap-1">{getModuleBadge(report.module)}<span className="text-[10px] font-bold text-slate-400 ">{report.type}</span></div></td>
                    <td className="px-4 py-3 text-center"><span className="text-xs font-medium text-slate-600">{report.date}</span></td>
                    <td className="px-4 py-3 text-right"><span className="text-sm font-bold text-blue-600 tabular-nums">{report.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span></td>
                    <td className="pl-4 pr-6 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => onView(report)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Visualizar no Sistema"><Eye size={15} /></button>
                        <button onClick={() => {
                          const data: ReportData = report.detalhesCalculo || { title: report.type, date: report.date, company: { name: report.client, cnpj: "" }, summary: { proventos: report.value, descontos: 0, saldo: report.value }, items: [], reference: report.id };
                          const key = `calc_preview_${Date.now()}`;
                          localStorage.setItem(key, JSON.stringify(data));
                          window.open(`${window.location.origin}/report?preview=${key}`, '_blank');
                        }} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all" title="Nova Guia (Impressão)"><ExternalLink size={15} /></button>
                        <button onClick={() => onEdit(report)} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all" title="Retomar Cálculo (Editar)"><Pencil size={15} /></button>
                        <button onClick={() => handleDelete(report.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all" title="Excluir Definitivamente"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && filteredReports.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24">
              <FolderOpen className="w-16 h-16 text-slate-300 mb-4" strokeWidth={1.5} />
              <h3 className="text-xl font-bold text-slate-700 mb-2">Nenhum relatório encontrado</h3>
              <p className="text-slate-500">Ajuste seus filtros ou gere novos cálculos.</p>
            </div>
          )}
        </div>

        <div className="bg-slate-50/80 border-t border-slate-100 px-8 py-5 flex items-center justify-between">
          <p className="text-xs font-bold text-slate-500 ">
            Mostrando <span className="text-slate-900">{filteredReports.length > 0 ? (currentPageIndex - 1) * ITEMS_PER_PAGE + 1 : 0} a {Math.min(currentPageIndex * ITEMS_PER_PAGE, filteredReports.length)}</span> de <span className="text-slate-900">{filteredReports.length}</span> relatórios
          </p>
          <div className="flex items-center gap-3">
            <button disabled={currentPageIndex === 1} onClick={() => setCurrentPageIndex(prev => prev - 1)} className={`px-5 py-2.5 border rounded-xl text-[10px] font-bold transition-all ${currentPageIndex === 1 ? 'bg-slate-100 border-slate-200 text-slate-400' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-600 hover:text-blue-600'}`}>Anterior</button>
            <button disabled={currentPageIndex === totalPages || totalPages === 0} onClick={() => setCurrentPageIndex(prev => prev + 1)} className={`px-5 py-2.5 border rounded-xl text-[10px] font-bold transition-all ${currentPageIndex === totalPages || totalPages === 0 ? 'bg-slate-100 border-slate-200 text-slate-400' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-600 hover:text-blue-600'}`}>Próximo</button>
          </div>
        </div>
      </div>
    </div>
  );
};
