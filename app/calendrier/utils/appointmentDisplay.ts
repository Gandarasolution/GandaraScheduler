import { AppointmentFieldOption } from '../types';

export const getAppointmentImageFieldCode = (
  options: AppointmentFieldOption[]
): string | undefined =>
  options.find(
    ({ Code, Libelle }) =>
      Code.toLowerCase().includes('image') || Libelle.toLowerCase().includes('image')
  )?.Code;
