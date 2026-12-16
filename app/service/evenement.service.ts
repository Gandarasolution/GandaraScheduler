import {deleteRequest, getRequest, postRequest, putRequest} from "./axios.service";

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

function toApiEventPayload(data: any) {
    const employeeId = data?.IdEmploye ?? data?.Employee?.IdPersonnel ?? data?.employee?.IdPersonnel ?? null;
    const ressourceId = data?.IdPlanningRessource ?? data?.Ressource?.IdPlanningRessource ?? null;
    const etiquetteId = data?.IdPlanningEtiquette ?? data?.Etiquette?.IdPlanningEtiquette ?? null;
    const employeeType = data?.Type ?? data?.Employee?.Type ?? data?.employee?.Type ?? null;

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

async function createEvenementEtat(etat: unknown) {
    return await postRequest('/demo/event/etat', etat, 'createEvenementEtat');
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


async function createEvenement(data: any) {
    const response = await postRequest(`/demo/event`, toApiEventPayload(data), 'createEvenement');
    return normalizeSingleEventResponse(response);
}


async function updateEvenement(id: string, data: any) {
    return await putRequest(`/demo/event/${id}`, toApiEventPayload(data), 'updateEvenement');
}

async function deleteEvenement(id: string) {
    return await deleteRequest(`/demo/event/${id}`, {}, 'deleteEvenement');
}

async function deleteEvenements(ids: string[]) {
    return await deleteRequest(`/demo/event`, { ids }, 'deleteEvenements' );
}

async function updateEvenementAndRessource(id: string, data: any) {
    const payload = {
        ...toApiEventPayload(data),
        Ressource: {
            CouleurFondPlanningRessource: data?.CouleurFondPlanningRessource ?? data?.Ressource?.CouleurFondPlanningRessource ?? null,
            CouleurBordurePlanningRessource: data?.CouleurBordurePlanningRessource ?? data?.Ressource?.CouleurBordurePlanningRessource ?? null,
            CouleurTextePlanningRessource: data?.CouleurTextePlanningRessource ?? data?.Ressource?.CouleurTextePlanningRessource ?? null,
            IdPlanningImage: data?.IdPlanningImage ?? data?.Ressource?.IdPlanningImage ?? null,
        },
    };    
    return await putRequest(`/demo/event/updateRessourceAndEvent/${id}`, payload, 'updateEvenementAndRessource');
}

async function divideEvenement(id: string, data: any) {
    const payload = {
        ...toApiEventPayload(data),
    };
    return await putRequest(`/demo/event/divide/${id}`, payload, 'divideEvenement');
}

async function repeatEvenement(repeatData: any) {
    const payload = {
       ...toApiEventPayload(repeatData)
    };    
    return await postRequest(`/demo/event/repeat/${repeatData.IdPlanningEvenement}`, payload, 'repeatEvenement');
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