import { request } from '@/shared/request.js';

export const getExamples = async () => (await request('examples')).examples;
