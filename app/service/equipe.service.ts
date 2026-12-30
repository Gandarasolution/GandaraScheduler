import { deleteRequest, getRequest, postRequest, putRequest } from "./axios.service";
import type { Equipe } from "../calendrier/types";

async function getEquipes() {
    return await getRequest(`/api/equipes`, 'getEquipes');
}

async function createEquipe(data: Pick<Equipe, "Nom">) {
    return await postRequest(`/api/equipes`, data, 'createEquipe');
}

async function checkDeleteEquipe(id: number) {
    return await getRequest(`/api/equipes/${id}/check-delete`, 'checkDeleteEquipe');
}

async function deleteEquipe(id: number, numberEmployeeCheck: number = 0) {
    return await deleteRequest(`/api/equipes/${id}`,{ numberEmployeeCheck }, 'deleteEquipe', );
}

async function getPoleActivites() {
    return await getRequest(`/api/pole-activites`, 'getPoleActivites');
}

async function updateEquipe(id: number, data: Equipe) {
    return await putRequest(`/api/equipes/${id}`, data, 'updateEquipe');
}

async function getEquipePersonnel(id: number) {
    return await getRequest(`/api/equipes/${id}/personnel`, 'getEquipePersonnel');
}


async function lockEquipe(id: number, nomPersonnel: string) {
    return await postRequest(`/api/equipes/${id}/lock`, {nomPersonnel}, 'lockEquipe');
}

async function unlockEquipe(id: number) {
    return await deleteRequest(`/api/equipes/${id}/unlock`, {}, 'unlockEquipe');
}

async function removeDroitsResponsableEquipe(id: number, idsEmployes: number[]) {
    return await deleteRequest(`/api/equipes/${id}/droits/responsable-equipe`, { idsEmployes }, 'removeDroitsResponsableEquipe');
}

async function addDroitsResponsableEquipe(id: number, idsEmployes: number[]) {
    return await postRequest(`/api/equipes/${id}/droits/responsable-equipe`, { idsEmployes }, 'addDroitsResponsableEquipe');
}

export default {
    getEquipes,
    createEquipe,
    deleteEquipe,
    getPoleActivites,
    updateEquipe,
    getEquipePersonnel,
    checkDeleteEquipe,
    lockEquipe,
    unlockEquipe,
    removeDroitsResponsableEquipe,
    addDroitsResponsableEquipe
}