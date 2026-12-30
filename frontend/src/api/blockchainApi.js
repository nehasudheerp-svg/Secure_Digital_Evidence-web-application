import axiosClient from './axiosClient';

export async function getBlockchainStatus() {
  const { data } = await axiosClient.get('/api/blockchain/status');
  return data;
}

export async function validateBlockchainChain() {
  const { data } = await axiosClient.get('/api/blockchain/validate');
  return data;
}

export async function getBlockchainChain() {
  const { data } = await axiosClient.get('/api/blockchain/chain');
  return data;
}

export async function registerEvidenceOnBlockchain(evidenceId) {
  const { data } = await axiosClient.post(
    `/api/blockchain/register/${encodeURIComponent(evidenceId)}`,
  );
  return data;
}

export async function getBlockchainRecord(evidenceId) {
  const { data } = await axiosClient.get(
    `/api/blockchain/record/${encodeURIComponent(evidenceId)}`,
  );
  return data;
}

export async function getBlockchainTransaction(txHash) {
  const { data } = await axiosClient.get(
    `/api/blockchain/transaction/${encodeURIComponent(txHash)}`,
  );
  return data;
}
