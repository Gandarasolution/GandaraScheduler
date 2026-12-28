import { getRequest, postRequest, putRequest, deleteRequest } from "./axios.service";

type ActiveFilters = Record<string, string[]>;


async function getRessourceById(ressourceId: number, timeoutMs: number = 5000) {
  return await getRequest(`/demo/ressources/${ressourceId}`, 'getRessourceById', { timeout: timeoutMs });
}

async function searchRessources(query: string = '', types: string[] = [], limit: number = 20, timeoutMs: number = 5000) {
  const params = new URLSearchParams();
  params.set('q', query ?? '');
  if (types.length > 0) {
    params.set('types', types.join(','));
  }
  params.set('limit', String(limit));
  

  return await getRequest(
    `/demo/ressources/search?${params.toString()}`,
    'searchRessources',
    { timeout: timeoutMs }
  );
}

async function getFilterOptionsDynamic(types: string, keys: string[]) {

  ////console.log(keys.join(','));
  
  const params = new URLSearchParams();
  if (types.length > 0) {
    params.set('types', types);
  }
  if (keys.length > 0) {
    params.set('keys', keys.join(','));
  }
  return await getRequest(`/demo/filters-options?${params.toString()}`, 'getFilterOptionsDynamic');
}

async function saveFilterOptions(viewType: string, activeFilters: ActiveFilters) {
  return await postRequest(
    '/demo/filters-options',
    { viewType, activeFilters },
    'saveFilterOptions'
  );
}


async function getRessourcesProjet(limit: number = 20, pageNum: number = 1, query: string = '', viewType: string = 'chantier-table', activeFilters: ActiveFilters = {}, idPlanningChantierVue: number, timeoutMs: number = 15000) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('pageNum', String(pageNum));
  params.set('q', query);
  params.set('viewType', viewType);
  params.set('idPlanningChantierVue', String(idPlanningChantierVue));
  Object.entries(activeFilters).forEach(([key, values]) => {
    if (values.length > 0) params.set(key, values.join(','));
  });

  return await getRequest(
    `/demo/ressources/projets?${params.toString()}`,
    'getRessourcesProjet',
    { timeout: timeoutMs }
  );
}

async function getManualEvents(limit: number = 20, pageNum: number = 1, query: string = '', activeFilters: { [key: string]: string[] } = {}, timeoutMs: number = 15000) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('pageNum', String(pageNum));
  params.set('q', query);

  for (const filterKey in activeFilters) {
    if (activeFilters[filterKey].length > 0) {
      params.set(filterKey, activeFilters[filterKey].join(','));
    }
  }

  return await getRequest(
    `/demo/ressources/manual-events?${params.toString()}`,
    'getManualEvents',
    { timeout: timeoutMs }
  );
}


async function getRubriquePaie(limit: number = 20, pageNum: number = 1, query: string = '', activeFilters: { [key: string]: string[] } = {}, timeoutMs: number = 15000) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('pageNum', String(pageNum));
  params.set('q', query);

  for (const filterKey in activeFilters) {
    if (activeFilters[filterKey].length > 0) {
      params.set(filterKey, activeFilters[filterKey].join(','));
    }
  }

  //console.log(activeFilters);

  return await getRequest(
    `/demo/ressources/rubrique-paie?${params.toString()}`,
    'getRubriquePaie',
    { timeout: timeoutMs }
  );
}

async function verifyUniqueCode(code: string) {

  const params = new URLSearchParams();
  params.set('code', code);
  const response = await getRequest(
    `/demo/ressources/verify-code?${params.toString()}`,
    'verifyUniqueCode'
  );
  return response
}

async function addRessourceManual(ressourceData: object) {
  return await postRequest('/demo/ressources/manual-events/create', ressourceData, 'addRessourceManual');
}

async function editRessource(ressourceId: number, ressourceData: object) {

  return await putRequest(`/demo/ressources/${ressourceId}`, ressourceData, 'editRessource');
}



async function appliedEvenementDefaultSettings(visibleEvents: string[]) {
    return await putRequest('/demo/ressources/application/display-settings', { visibleEvents }, 'appliedEvenementDefaultSettings');
}

export default {
  getRessourceById,
  searchRessources,
  getRessourcesProjet,
  getManualEvents,
  getRubriquePaie,
  getFilterOptionsDynamic,
  verifyUniqueCode,
  addRessourceManual,
  editRessource,
  saveFilterOptions,
  appliedEvenementDefaultSettings
};
