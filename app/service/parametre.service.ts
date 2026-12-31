import { getRequest, postRequest, putRequest, deleteRequest } from "./axios.service";


async function getPlanningParameters(listeIdParametres: string[]) {
  return await getRequest(`/api/parametres/${listeIdParametres.join(',')}`, 'getPlanningParameters');
}

async function setPlanningParametre(idParametre: string, valeurParametre: string | number | boolean) {
  return await putRequest(`/api/parametres/${idParametre}`, { valeurParametre }, 'setParametre');
}

async function getTempsJournalier() {
  return await getRequest(`/api/parametres/${'Planning.HeuresJournee'}`, 'getTempsJournalier');
}

async function updateTempsJournalier(valeurParametre: string | number | boolean) {
  return await putRequest(`/api/parametres/${'Planning.HeuresJournee'}`, { valeurParametre }, 'updateTempsJournalier');
}

async function getPcEventDisplayConfig() {
  return await getPlanningParameters(['Planning.AffichageEvenement']);
}

async function savePcEventDisplayConfig(config: string) {
  return await setPlanningParametre('Planning.AffichageEvenement', config);
}

export default {
  getPlanningParameters,
  setPlanningParametre,
  getTempsJournalier,
  updateTempsJournalier,
  getPcEventDisplayConfig,
  savePcEventDisplayConfig,
};