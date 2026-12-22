import { DayType } from "../calendrier";
import { AppointmentDisplayType, AppointmentFieldPlacement } from "../calendrier/types";
import { getRequest, postRequest, putRequest, deleteRequest } from "./axios.service";

async function getCalendarConfigsByUserId(userId: number, idPlanning: number) {
    if (!idPlanning) {
      console.error('idPlanning is required to fetch calendar configurations.');
      return null;
    }
  return await getRequest(`/api/planning/vue/user/${userId}?idPlanning=${idPlanning}`, 'getCalendarConfigsByUserId');
}

async function getNonWorkingDates(years: number[], idPlanningVue?: number, typeJourCode?: string) {
  const params = new URLSearchParams({ years: years.join(',') });
  if (idPlanningVue !== undefined) params.set('idPlanningVue', String(idPlanningVue));
  if (typeJourCode !== undefined) params.set('typeJourCode', typeJourCode);
  return await getRequest(`/api/planning/non-working-dates?${params.toString()}`, 'getNonWorkingDatesByPlanningId');
}

async function editNonWorkingDate(data: {id: number, date: Date, typeJourCode: string}) {
  return await putRequest(`/api/planning/non-working-dates/${data.id}`, { nonWorkingDate: data.date, typeJourCode: data.typeJourCode }, 'editNonWorkingDate');
}

async function addNonWorkingDatesToPlanning(nonWorkingDate: number, codeType: string) {  
  return await postRequest(`/api/planning/non-working-dates`, { nonWorkingDate, typeJourCode: codeType }, 'addNonWorkingDatesToPlanning');
}

async function removeNonWorkingDatesFromPlanning(idDate: number) {
  return await deleteRequest(`/api/planning/${idDate}/non-working-dates`, {}, 'removeNonWorkingDatesFromPlanning');
}

async function createCalendarConfig(data: object) {
  return await postRequest('/api/planning/vue', data, 'createCalendarConfig');
}

async function updateCalendarConfig(id: number, data: object) {
  return await putRequest(`/api/planning/vue/${id}`, data, 'updateCalendarConfig');
}

async function deleteCalendarConfig(id: number) {
  return await deleteRequest(`/api/planning/vue/${id}`, {}, 'deleteCalendarConfig');
}

async function lockCalendarConfig(id: number) {
  return await postRequest(`/api/planning/vue/${id}/lock`, {}, 'lockCalendarConfig');
}

async function getLastVueForUser() {
  return await getRequest(`/api/planning/getLastVue`, 'getLastVueForUser');
}

async function setLastVueForUser(idVue: number) {
  return await postRequest(`/api/planning/setLastVue`, { idVue }, 'setLastVueForUser');
}

async function getLastPositionForUser() {
  return await getRequest(`/api/planning/getLastPosition`, 'getLastPositionForUser');
}

async function setLastPositionForUser(date: number) {
  return await postRequest(`/api/planning/setLastPosition`, { date }, 'setLastPositionForUser');
}

async function getVueDetails(id: number) {
  return await getRequest(`/api/planning/vue/${id}`, 'getVueDetails');
}


async function getLastChantierView() {
  return await getRequest('/api/planning/chantier/getLastVue', 'getLastChantierView');
}

async function setLastChantierView(idVue: number) {
  return await postRequest('/api/planning/chantier/setLastVue', { idVue }, 'setLastChantierView');
}

async function getChantierViewDetails(id: number, viewType: string) {
  return await getRequest(`/api/planning/chantier/vue/${id}?viewType=${viewType}`, 'getChantierViewDetails');
}

async function getChantierViewsByUserId(userId: number) {
  return await getRequest(`/api/planning/chantier/vue/user/${userId}`, 'getChantierViewsByUserId');
}

async function createChantierView(data: {
  planningVue: Record<string, unknown>;
  filtres: {[k: string]: string[]};
  utilisateursAutorises: number[];
}) {
  const planningVue = data.planningVue;
  const chantierPlanningVue = {
    IdPlanningVue: planningVue.IdPlanningVue ?? planningVue.id,
    LibellePlanningVue: planningVue.LibellePlanningVue ?? planningVue.libelle,
    DescriptionPlanningVue: planningVue.DescriptionPlanningVue ?? planningVue.description ?? '',
    IdPlanningImage: planningVue.IdPlanningImage ?? planningVue.idImage ?? null,
    filtres: data.filtres,
    ChantierColonnes: planningVue.ChantierColonnes ?? planningVue.columns ?? [],
  };

  return await postRequest('/api/planning/chantier/vue', {
      planningVue: chantierPlanningVue,
      utilisateursAutorises: data.utilisateursAutorises,
    }, 'createChantierView');
}

async function updateChantierView(id: number, data: {
  planningVue: Record<string, unknown>;
  filtres: {[k: string]: string[]};
  utilisateursAutorises: number[];
}) {
  const planningVue = data.planningVue;
  const chantierPlanningVue = {
    IdPlanningVue: planningVue.IdPlanningVue ?? planningVue.id,
    LibellePlanningVue: planningVue.LibellePlanningVue ?? planningVue.libelle,
    DescriptionPlanningVue: planningVue.DescriptionPlanningVue ?? planningVue.description ?? '',
    IdPlanningImage: planningVue.IdPlanningImage ?? planningVue.idImage ?? null,
    filtres: data.filtres,
    ChantierColonnes: planningVue.ChantierColonnes ?? planningVue.columns ?? [],
  };

  return await putRequest(
    '/api/planning/chantier/vue/' + id,
    {
      planningVue: chantierPlanningVue,
      utilisateursAutorises: data.utilisateursAutorises,
    },
    'updateChantierView',
  );
}

const getPlanningDisplayParams = (typeEvenement?: AppointmentDisplayType) => {
  const params = new URLSearchParams();
  if (typeEvenement) params.set('typeEvenement', typeEvenement);
  return params.toString() ?? null;
};

async function getMobileAppointmentDisplayConfig() {
  return await getRequest(`/api/planning/mobile/settings`, 'getMobileAppointmentDisplayConfig');
}

async function getMobileAppointmentDisplayConfigSettings(type: AppointmentDisplayType) {
  const params = getPlanningDisplayParams(type);
  return await getRequest(`/api/planning/mobile/settings?${params}`, 'getMobileAppointmentDisplayConfigSettings');
}

async function getPcAppointmentDisplaySettings(type?: AppointmentDisplayType) {
  const params = getPlanningDisplayParams(type);
  return await getRequest(`/api/planning/pc/settings?${params}`, 'getPcAppointmentDisplaySettings');
}


async function saveMobileAppointmentDisplayConfig(data: {
  idPersonnel: number;
  typeEvenement: AppointmentDisplayType;
  primaryFields: AppointmentFieldPlacement[];
  secondaryFields: AppointmentFieldPlacement[];
}) {
  const params = getPlanningDisplayParams(data.typeEvenement);
  return await postRequest('/api/planning/mobile/save?' + params, data, 'saveMobileAppointmentDisplayConfig');
}

async function savePcAppointmentDisplayConfig(data: {
  typeEvenement: AppointmentDisplayType;
  pcFields: AppointmentFieldPlacement[];
}) {
  const params = getPlanningDisplayParams(data.typeEvenement);
  return await postRequest('/api/planning/pc/save?' + params, data, 'savePcAppointmentDisplayConfig');
}

async function deleteChantierVue(id: number) {
  return await deleteRequest(`/api/planning/chantier/vue/${id}`, {}, 'deleteChantierVue');
}


async function updateDayType(dayType: DayType) {
  return await putRequest(`/api/planning/day-type/${dayType.Code}`, dayType, 'updateDayType');
}

async function addDayType(dayType: DayType) {
  return await postRequest(`/api/planning/day-type`, dayType, 'addDayType');
}

async function removeDayType(dayTypeId: string, numberDayCheck: number) {
  return await deleteRequest(`/api/planning/day-type/${dayTypeId}`, { numberDayCheck }, 'removeDayType' );
}

async function getDayTypes(idPlanningVue?: number | null ) {
  const params = new URLSearchParams();
  if (idPlanningVue !== undefined && idPlanningVue !== null) {
    params.set('idPlanningVue', idPlanningVue.toString());
  }
  return await getRequest(`/api/planning/day-type?${params.toString()}`, 'getDayTypes');
}

async function getAvailableColumns(viewType: string, timeoutMs: number = 5000) {
  const params = new URLSearchParams();
  params.set('viewType', viewType);
  return await getRequest(`/api/planning/vue/available-columns?${params.toString()}`, 'getAvailableColumns', { timeout: timeoutMs });
}

async function getAvailablesYearForNonWorkingDate() {
  return await getRequest(`/api/planning/non-working-dates/available-years`, 'getAvailablesYearForNonWorkingDate');
}

async function onCheckDeleteDayType(id: string) {
  return await getRequest(`/api/planning/day-type/${id}/delete-impact`, 'onCheckDeleteDayType');
}

async function reorderDayTypes(orderedDayTypes: DayType[], idPlanningVue?: number | null) {
  const params = new URLSearchParams();
  if (idPlanningVue !== undefined && idPlanningVue !== null) {
    params.set('idPlanningVue', idPlanningVue.toString());
  }
  return await putRequest(`/api/planning/day-type/reorder?${params.toString()}`, { orderedDayTypes }, 'reorderDayTypes');
}


export default {
  getCalendarConfigsByUserId,
  createCalendarConfig,
  updateCalendarConfig,
  deleteCalendarConfig,
  addNonWorkingDatesToPlanning,
  removeNonWorkingDatesFromPlanning,
  getNonWorkingDates,
  lockCalendarConfig,
  getLastVueForUser,
  setLastVueForUser,
  getLastPositionForUser,
  setLastPositionForUser,
  getVueDetails,
  getLastChantierView,
  getChantierViewDetails,
  getChantierViewsByUserId,
  createChantierView,
  updateChantierView,
  getMobileAppointmentDisplayConfig,
  getMobileAppointmentDisplayConfigSettings,
  getPcAppointmentDisplaySettings,
  saveMobileAppointmentDisplayConfig,
  savePcAppointmentDisplayConfig,
  setLastChantierView,
  deleteChantierVue,
  updateDayType,
  addDayType,
  removeDayType,
  getDayTypes,
  getAvailableColumns,
  getAvailablesYearForNonWorkingDate,
  editNonWorkingDate,
  onCheckDeleteDayType,
  reorderDayTypes
};
