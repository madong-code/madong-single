import { requestClient } from '#/api/request';

export interface DemoNote {
  id: string;
  title: string;
  content: string;
  status: number;
  created_at?: number;
}

export const MadongDemoService = {
  listNotes: () => requestClient.get<DemoNote[]>('/demo/notes'),
  createNote: (data: { title: string; content: string }) =>
    requestClient.post<DemoNote>('/demo/notes', data),
};
