import api from './apiClient';

const triggerFileDownload = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const reportsService = {
  async downloadAnalysisCsv(analysisId?: string): Promise<void> {
    const url = analysisId ? `/reports/analyses/${analysisId}/csv` : '/reports/analyses/csv';
    const response = await api.get(url, { responseType: 'blob' });
    triggerFileDownload(
      response.data,
      analysisId ? `analysis_${analysisId}.csv` : `analyses_report_${Date.now()}.csv`
    );
  },

  async downloadAnalysisPdf(analysisId: string): Promise<void> {
    const response = await api.get(`/reports/analyses/${analysisId}/pdf`, {
      responseType: 'blob',
    });
    triggerFileDownload(response.data, `analysis_report_${analysisId}.pdf`);
  },

  async downloadViolationsCsv(params?: Record<string, string>): Promise<void> {
    const response = await api.get('/reports/violations/csv', {
      params,
      responseType: 'blob',
    });
    triggerFileDownload(response.data, `violations_report_${Date.now()}.csv`);
  },

  async downloadComprehensivePdf(params?: { days?: number; site_id?: string }): Promise<void> {
    const response = await api.get('/reports/safety-summary/pdf', {
      params,
      responseType: 'blob',
    });
    triggerFileDownload(response.data, `safety_summary_report_${Date.now()}.pdf`);
  },
};
