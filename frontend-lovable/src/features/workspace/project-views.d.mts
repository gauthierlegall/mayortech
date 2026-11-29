export type ProjectView = 'notes' | 'actions' | 'planning' | 'terrain' | 'urbanisme' | 'social' | 'culture' | 'documents' | 'mail';
export function projectViewIds(project: { commission_id?: string; specialization?: string }, profile: string, hasModule: (id: string) => boolean): readonly ProjectView[];
