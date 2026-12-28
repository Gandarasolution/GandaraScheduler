import { axiosAgent, getRequest } from "./axios.service";
import { DroitsRessource } from "../calendrier/types";

type PermissionResourceType = 'Paie' | 'Rubrique Perso';

function getPermissionResourcePath(typeRessource: PermissionResourceType): string {
  return typeRessource === 'Paie' ? 'rubrique-social' : 'rubrique-personnalisee';
}

async function getPermissions(idRessource: number) {
  const uri = `/demo/permissions/rubrique/${idRessource}`;
  return await getRequest(uri, 'getPermissions');
}

async function setPermissions(
  idRessource: number,
  typeRessource: PermissionResourceType,
  data: { IdPersonnel: number; droits: DroitsRessource }[]
) {
  const uri = `/demo/permissions/${getPermissionResourcePath(typeRessource)}/${idRessource}`;
  const response = await axiosAgent.put(uri, data);
  return response.data;
}



export default {
  getPermissions,
  setPermissions
};
