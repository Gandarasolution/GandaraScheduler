import { ImageType } from "../calendrier";
import { getRequest, putRequest } from "./axios.service";

export type DisplaySettings = {
  CouleurBordureParDefaut: string;
  CouleurFondParDefaut: string;
  CouleurTexteParDefaut: string;
  ImageParDefaut: ImageType | null;
};

export type PcChantierDefaultColors = Pick<
  DisplaySettings,
  "CouleurBordureParDefaut" | "CouleurFondParDefaut" | "CouleurTexteParDefaut"
>;

export type DisplaySettingsUpdate = {
  CouleurBordureParDefaut?: string;
  CouleurFondParDefaut?: string;
  CouleurTexteParDefaut?: string;
  ImageParDefaut?: string;
};

async function getDisplaySettings() {
  return await getRequest('/demo/planning/display-settings', 'getDisplaySettings');
}

async function updateDisplaySettings(data: DisplaySettingsUpdate) {
  return await putRequest('/demo/planning/display-settings', data, 'updateDisplaySettings');
}

export default {
  getDisplaySettings,
  updateDisplaySettings,
};