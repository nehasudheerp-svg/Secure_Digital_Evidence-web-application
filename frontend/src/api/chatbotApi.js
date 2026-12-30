import axiosClient from './axiosClient';

export async function getChatbotStatus() {
  const { data } = await axiosClient.get('/api/chatbot/status');
  return data;
}

export async function askChatbot({ question, evidence_id = null, case_id = null }) {
  const payload = { question };
  if (evidence_id) payload.evidence_id = evidence_id;
  if (case_id) payload.case_id = case_id;

  const { data } = await axiosClient.post('/api/chatbot/ask', payload, {
    timeout: 60000,
  });
  return data;
}

export async function getChatHistory(params = {}) {
  const { data } = await axiosClient.get('/api/chatbot/history', { params });
  return data;
}

export async function clearChatHistory() {
  const { data } = await axiosClient.delete('/api/chatbot/history');
  return data;
}
