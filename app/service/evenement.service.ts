import {deleteRequest, getRequest, postRequest, putRequest} from "./axios.service";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown): Record<string, unknown> {
    if (!isRecord(value)) {
        throw new TypeError("Les données de l'evenement doivent etre un objet.");
    }
    return value;
}

function normalizeEvent(rawEvent: any) {
    if (!rawEvent || typeof rawEvent !== 'object') {
        return rawEvent;
    }

    const employee = rawEvent.Employee ?? rawEvent.employee ?? null;

    return {
        ...rawEvent,
        Employee: employee,
        PlanningEvenementPriorite: rawEvent.PlanningEvenementPriorite ?? rawEvent.priority ?? 0,
    };
}

function normalizeEventListResponse(response: any) {
    if (response?.success && response?.data && typeof response.data === 'object') {
        const appointments = Array.isArray(response.data.appointments)
            ? response.data.appointments.map(normalizeEvent)
            : [];
        const ressources = Array.isArray(response.data.ressources)
            ? response.data.ressources
            : [];

        return {
            ...response,
            data: {
                ...response.data,
                appointments,
                ressources,
            },
        };
    }

    if (Array.isArray(response)) {
        return {
            success: true,
            data: response.map(normalizeEvent),
        };
    }

    if (response?.success && Array.isArray(response.data)) {
        return {
            ...response,
            data: response.data.map(normalizeEvent),
        };
    }

    return response;
}

function normalizeSingleEventResponse(response: any) {
    if (response?.success && response?.data && typeof response.data === 'object') {
        const appointments = Array.isArray(response.data.appointments)
            ? response.data.appointments.map(normalizeEvent)
            : [];
        const ressources = Array.isArray(response.data.ressources)
            ? response.data.ressources
            : [];

        return {
            ...response,
            data: {
                ...response.data,
                appointments,
                ressources,
            },
        };
    }

    if (Array.isArray(response)) {
        return {
            success: true,
            data: normalizeEvent(response[0] ?? null),
        };
    }

    if (response?.success && Array.isArray(response.data)) {
        return {
            ...response,
            data: normalizeEvent(response.data[0] ?? null),
        };
    }

    if (response?.success && response?.data) {
        return {
            ...response,
            data: normalizeEvent(response.data),
        };
    }

    return response;
}

function toApiEventPayload(payload: unknown) {
    const data = requireRecord(payload);
    const employee = isRecord(data.Employee) ? data.Employee : null;
    const employeeLowercase = isRecord(data.employee) ? data.employee : null;
    const resource = isRecord(data.Ressource) ? data.Ressource : null;
    const tag = isRecord(data.Etiquette) ? data.Etiquette : null;
    const employeeId = data.IdEmploye ?? employee?.IdPersonnel ?? employeeLowercase?.IdPersonnel ?? null;
    const ressourceId = data.IdPlanningRessource ?? resource?.IdPlanningRessource ?? null;
    const etiquetteId = data.IdPlanningEtiquette ?? tag?.IdPlanningEtiquette ?? null;
    const employeeType = data.Type ?? employee?.Type ?? employeeLowercase?.Type ?? null;

    if ('Date' in data) {
        return {
            IdEmploye: employeeId,
            Type: employeeType,
            Date: data.Date,
            AnnotationPlanningEvenement: data?.AnnotationPlanningEvenement ?? null,
            IdPlanningRessource: ressourceId,
            IdPlanningEtat: data?.IdPlanningEtat ?? null,
        };
    }

    return {
        IdEmploye: employeeId,
        Type: employeeType,
        DebutPlanningEvenement: data?.DebutPlanningEvenement ?? null,
        FinPlanningEvenement: data?.FinPlanningEvenement ?? null,
        AnnotationPlanningEvenement: data?.AnnotationPlanningEvenement ?? null,
        IdPlanningRessource: ressourceId,
        IdPlanningEtiquette: etiquetteId,
        IdPlanningEtat: data?.IdPlanningEtat ?? null,
        PlanningEvenementPriorite: data?.PlanningEvenementPriorite ?? 0,
        DateCoupure: data?.DateCoupure ?? null,
    };
}


async function unlockEvenement(id: number | undefined | null) {
    if (id === null || id === undefined) return Promise.resolve();
    return await postRequest(`/demo/event/${id}/unlock`, {}, 'unlockEvenement');
}

async function lockQuickEvenement(id: number | undefined | null) {
    if (id === null || id === undefined) return Promise.resolve();
    return await postRequest(`/demo/event/${id}/lock-quick`, {}, 'quickLockEvenement');
}

async function getEvenements(startDate: number, endDate: number, employeeIds?: number[]) {
    const startStr = new Date(startDate).toISOString().split('T')[0];
    const endStr = new Date(endDate).toISOString().split('T')[0];
    const normalizedEmployeeIds = [...new Set((employeeIds ?? []).map(Number))]
        .filter(Number.isFinite);
    const employeeQuery = normalizedEmployeeIds.length > 0
        ? `?idEmployee=${encodeURIComponent(normalizedEmployeeIds.join(','))}`
        : '';

    const response = await getRequest(`/demo/event/${startStr}/${endStr}${employeeQuery}`, 'getEvenements');
    return normalizeEventListResponse(response);
}

async function getEvenement(id: number) {
    const response = await getRequest(`/demo/event/${id}`, 'getEvenement');
    return normalizeSingleEventResponse(response);
}

async function getEvenementEtats(type: string) {
    return await getRequest(`/demo/event/etat/${encodeURIComponent(type)}`, 'getEvenementEtats');
}

async function updateEvenementEtat(id: number, etat: unknown) {
    return await putRequest(`/demo/event/etat/${id}`, etat, 'updateEvenementEtat');
}

async function createEvenementEtat(type: string, etat: unknown) {
    return await postRequest(`/demo/event/etat/${encodeURIComponent(type)}`, etat, 'createEvenementEtat');
}

async function deleteEvenementEtat(id: number) {
    return await deleteRequest(`/demo/event/etat/${id}`, {}, 'deleteEvenementEtat');
}

async function getEvenementEtatDeleteImpact(id: number) {
    return await getRequest(`/demo/event/etat/${id}/delete-impact`, 'getEvenementEtatDeleteImpact');
}

async function deactivateEvenementEtat(id: number) {
    return await postRequest(`/demo/event/etat/${id}/desactivate`, {}, 'deactivateEvenementEtat');
}

async function getEvenementByUser(id: string, type: 'SALARIE' | 'INTERIM') {
    const response = await getRequest(`/demo/event?employee=${id}&type=${type}`, 'getEvenementByUser');
    return normalizeEventListResponse(response);
}


async function createEvenement(data: unknown) {
    const response = await postRequest(`/demo/event`, toApiEventPayload(data), 'createEvenement');
    return normalizeSingleEventResponse(response);
}


async function updateEvenement(id: string, data: unknown) {
    return await putRequest(`/demo/event/${id}`, toApiEventPayload(data), 'updateEvenement');
}

async function deleteEvenement(id: string) {
    return await deleteRequest(`/demo/event/${id}`, {}, 'deleteEvenement');
}

async function deleteEvenements(ids: string[]) {
    return await deleteRequest(`/demo/event`, { ids }, 'deleteEvenements' );
}

async function updateEvenementAndRessource(id: string, input: unknown) {
    const data = requireRecord(input);
    const resource = isRecord(data.Ressource) ? data.Ressource : null;
    const apiPayload = {
        ...toApiEventPayload(data),
        Ressource: {
            CouleurFondPlanningRessource: data.CouleurFondPlanningRessource ?? resource?.CouleurFondPlanningRessource ?? null,
            CouleurBordurePlanningRessource: data.CouleurBordurePlanningRessource ?? resource?.CouleurBordurePlanningRessource ?? null,
            CouleurTextePlanningRessource: data.CouleurTextePlanningRessource ?? resource?.CouleurTextePlanningRessource ?? null,
            IdPlanningImage: data.IdPlanningImage ?? resource?.IdPlanningImage ?? null,
        },
    };    
    return await putRequest(`/demo/event/updateRessourceAndEvent/${id}`, apiPayload, 'updateEvenementAndRessource');
}

async function divideEvenement(id: string, data: unknown) {
    const payload = {
        ...toApiEventPayload(data),
    };
    return await putRequest(`/demo/event/divide/${id}`, payload, 'divideEvenement');
}

async function repeatEvenement(input: unknown) {
    const repeatData = requireRecord(input);
    const eventId = repeatData.IdPlanningEvenement;
    if (typeof eventId !== 'number' && typeof eventId !== 'string') {
        throw new TypeError("L'identifiant de l'evenement a repeter est invalide.");
    }
    const apiPayload = {
       ...toApiEventPayload(repeatData)
    };    
    return await postRequest(`/demo/event/repeat/${eventId}`, apiPayload, 'repeatEvenement');
}

async function transferPlanning(data: {
    sourceEmployeeId: number;
    targetEmployeeId: number;
    startDate: string;
    endDate: string;
}) {
    return await postRequest('/demo/event/transfer', data, 'transferPlanning');
}


export default {

    getEvenements,
    getEvenement,
    getEvenementEtats,
    updateEvenementEtat,
    createEvenementEtat,
    deleteEvenementEtat,
    getEvenementEtatDeleteImpact,
    deactivateEvenementEtat,
    getEvenementByUser,
    createEvenement,
    updateEvenement,
    deleteEvenement,
    updateEvenementAndRessource,
    divideEvenement,
    repeatEvenement,
    transferPlanning,
    deleteEvenements,
    unlockEvenement,
    lockQuickEvenement
}