import { deleteRequest, getRequest, postRequest, putRequest } from "./axios.service";

async function getEmployeesPlanning() {
    return await getRequest(`/api/employees/planning`, 'getEmployees');
}

async function getEmployeesPag(limit: number = 20, pageNum: number = 1, query: string = '', activeFilters: { [key: string]: string[] } = {}, timeoutMs: number = 15000) {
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
        `/api/employees/search?${params.toString()}`,
        'getEmployees',
        { timeout: timeoutMs }
    );
}

async function getEmployee(id: number) {
    return await getRequest(`/api/employees/${id}`, 'getEmployee');
}

async function updateEquipeEmployee(id: number, data: object) {
    return await putRequest(`/api/employees/équipe/${id}`, data, 'updateEquipeEmployee');
}

async function getAllUsersActif() {
  return await getRequest(`/api/employees`, 'getAllUsersActif');
}


async function lockEmployee(id: number, nomPersonnel: string) {
    return await postRequest(`/api/employees/${id}/lock`, { nomPersonnel }, 'lockEmployee');
}

async function unlockEmployee(id: number) {
    return await deleteRequest(`/api/employees/${id}/unlock`, {}, 'unlockEmployee');
}






export default {
    getEmployeesPlanning,
    getEmployee,
    updateEquipeEmployee,
    getEmployeesPag,
    getAllUsersActif,
    lockEmployee,
    unlockEmployee,

}