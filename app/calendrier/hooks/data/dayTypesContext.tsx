import React, { createContext, useState, useContext, ReactNode, useRef, useCallback, useMemo } from "react";
import { DayType } from "../../types";
import { calendarConfigService } from '@/app/service';
import { useAuth } from "../utils/AuthContext";

type NonWorkingDate = { Id: number; TypeJourCode: string };
type NonWorkingDateApiItem = {
    DatePlanningJourNontravaille: string;
    IdPlanningJourNontravaille: string | number;
    TypeJourCode: string;
};

interface DayTypesContextType {
    DayTypes: Array<DayType> | null;
    setDayTypes: React.Dispatch<React.SetStateAction<Array<DayType> | null>>;
    updateDayType: (updatedDayType: DayType) => Promise<{ success: boolean; message?: string }>;
    addDayType: (newDayType: DayType) => Promise<{ success: boolean; message?: string }>;
    removeDayType: (dayTypeId: string, numberDayCheck: number) => Promise<{ success: boolean; message?: string }>;
    fetchDayTypes: (idPlanningVue?: number | null) => Promise<{ success: boolean; message?: string }>;
    onCheckDeleteDayType: (id: string) => Promise<{ success: boolean; message?: string; checkRequired: boolean }>;
    nonWorkingDates: Record<string, NonWorkingDate>;
    loadNonWorkingDates: (
        years: number[],
        viewId?: number,
        typeJourCode?: string
    ) => Promise<{ success: boolean; message: string }>;
    setNonWorkingDates: React.Dispatch<React.SetStateAction<Record<string, NonWorkingDate>>>;
    reorderDayTypes: (orderedDayTypes: DayType[], idPlanningVue?: number | null) => Promise<{ success: boolean; message?: string }>;
}

const DayTypesContext = createContext<DayTypesContextType | undefined>(undefined);

export const DayTypesProvider = ({ children }: { children: ReactNode }) => {
    const { currentVueId } = useAuth();
    const currentVueIdRef = useRef(currentVueId);
    currentVueIdRef.current = currentVueId;
    const [dayTypes, setDayTypes] = useState<Array<DayType> | null>(null);
    const [nonWorkingDates, setNonWorkingDates] = useState<Record<string, NonWorkingDate>>({});

    const updateDayType = useCallback(async (updatedDayType: DayType): Promise<{ success: boolean; message?: string }> => {
        try {
            const response = await calendarConfigService.updateDayType(updatedDayType);
            if (response && response.success) {
                setDayTypes(response.data);
                return { success: true };
            } else {
                return { success: false, message: response.message || "Failed to update day type" };
            }
        } catch (error) {
            console.error("Error updating day type:", error);
            return { success: false, message: "An error occurred while updating the day type" };
        }
    }, []);

    const addDayType = useCallback(async (newDayType: DayType): Promise<{ success: boolean; message?: string }> => {
        try {
            const response = await calendarConfigService.addDayType(newDayType);
            if (response && response.success) {
                setDayTypes(response.data);
                return { success: true };
            } else {
                return { success: false, message: response.message || "Failed to add day type" };
            }
        } catch (error) {
            console.error("Error adding day type:", error);
            return { success: false, message: "An error occurred while adding the day type" };
        }
    }, []);

    const removeDayType = useCallback(async (dayTypeId: string, numberDayCheck: number): Promise<{ success: boolean; message?: string }> => {
        try {
            const response = await calendarConfigService.removeDayType(dayTypeId, numberDayCheck);
            if (response && response.success) {
                setNonWorkingDates(current => {
                    const updatedDates = { ...current };
                    // Supprimer toutes les entrées correspondant au dayTypeId
                    for (const date in updatedDates) {
                        if (updatedDates[date].TypeJourCode === dayTypeId) {
                            delete updatedDates[date];
                        }
                    }
                    return updatedDates;
                });
                setDayTypes(response.data);
                return { success: true };
            } else {
                return { success: false, message: response.message || "Failed to remove day type" };
            }
        } catch (error) {
            console.error("Error removing day type:", error);
            return { success: false, message: "An error occurred while removing the day type" };
        }
    }, []);

    const fetchDayTypes = useCallback(async (idPlanningVue?: number | null): Promise<{ success: boolean; message?: string }> => {
        try {
            const response = await calendarConfigService.getDayTypes(idPlanningVue);
            if (response && response.success && response.data) {
                setDayTypes(response.data);
                return { success: true };
            } else {
                return { success: false, message: response.message || "Failed to fetch day types" };
            }
        } catch (error) {
            console.error("Error fetching day types:", error);
            return { success: false, message: "An error occurred while fetching the day types" };
        }
    }, []);

    const onCheckDeleteDayType = useCallback(async (id: string): Promise<{ success: boolean; message?: string; checkRequired: boolean }> => {
        try {
            const response = await calendarConfigService.onCheckDeleteDayType(id);
            if (response && response.success) {
                return { success: true, checkRequired: response.checkRequired, message: response.message };
            } else {
                return { success: false, message: response.message || "Failed to check delete day type", checkRequired: false };
            }
        } catch (error) {
            console.error("Error checking delete day type:", error);
            return { success: false, message: "An error occurred while checking the delete day type" , checkRequired: false };
        }
    }, []);

    const loadNonWorkingDates = useCallback(async (
        years: number[],
        viewId?: number,
        typeJourCode?: string
    ): Promise<{ success: boolean; message: string }> => {
          const result = await calendarConfigService.getNonWorkingDates(years, viewId, typeJourCode);
          //console.log('Résultat du chargement des jours non travaillés :', result);
          if (result?.success && result.data) {
            const activeViewId = Number(currentVueIdRef.current);
            if (viewId !== undefined && activeViewId > 0 && activeViewId !== viewId) {
              return { success: true, message: 'Chargement ignoré pour une ancienne vue.' };
            }
            

            const fetchedDayTypes = result.data.typesNonWorkingDates;
            const visibleDayTypes = Array.isArray(fetchedDayTypes)
              ? fetchedDayTypes.filter((dayType: DayType) =>
                  viewId === undefined ||
                  (dayType.isLocked || Number(dayType.IdPlanningVue) === Number(viewId))
                )
              : [];

            const visibleDayTypeIds = new Set(visibleDayTypes.map((dayType: DayType) => String(dayType.Code)));
            const filteredNonWorkingDates = (result.data.nonWorkingDates || []).filter(
              (nonWorkingDate: NonWorkingDateApiItem) =>
                (viewId === undefined || visibleDayTypeIds.has(String(nonWorkingDate.TypeJourCode))) &&
                (typeJourCode === undefined || String(nonWorkingDate.TypeJourCode) === typeJourCode)
            );

            const fetchedDateRecords = Object.fromEntries(
              filteredNonWorkingDates.map((nonWorkingDate: NonWorkingDateApiItem) => [
                  nonWorkingDate.DatePlanningJourNontravaille,
                  { Id: Number(nonWorkingDate.IdPlanningJourNontravaille), TypeJourCode: nonWorkingDate.TypeJourCode }
              ])
            );
    
            setNonWorkingDates((currentDates) => {
              const updatedDates = { ...currentDates };
              const requestedYears = new Set(years);
              for (const date of Object.keys(updatedDates)) {
                if (
                  requestedYears.has(Number(date.slice(0, 4))) &&
                  (typeJourCode === undefined ||
                    String(updatedDates[date].TypeJourCode) === typeJourCode)
                ) {
                  delete updatedDates[date];
                }
              }
              return { ...updatedDates, ...fetchedDateRecords };
            });

            if (!Array.isArray(fetchedDayTypes)) {
              console.warn('Les types de jours non travaillés ne sont pas au format attendu :', fetchedDayTypes);
            } else if (typeJourCode === undefined) {
              setDayTypes(fetchedDayTypes);
            }
    
    
            return { success: true, message: 'Jours non travaillés chargés avec succès' };
          }else {
            return { success: false, message: result?.message || 'Erreur lors du chargement des jours non travaillés'};
          }
      }, []);

      const reorderDayTypes = useCallback(async (orderedDayTypes: DayType[], idPlanningVue?: number | null): Promise<{ success: boolean; message?: string }> => {
        try {
            const response = await calendarConfigService.reorderDayTypes(orderedDayTypes, idPlanningVue);
            if (response && response.success) {
                setDayTypes(response.data);
                return { success: true };
            }
            else {
                return { success: false, message: response.message || "Failed to reorder day types" };
            }
        } catch (error) {
            console.error("Error reordering day types:", error);
            return { success: false, message: "An error occurred while reordering the day types" };
        }
    }, []);
    
    const value = useMemo(
        () => ({
            DayTypes: dayTypes,
            setDayTypes,
            updateDayType,
            addDayType,
            removeDayType,
            fetchDayTypes,
            onCheckDeleteDayType,
            nonWorkingDates,
            reorderDayTypes,
            loadNonWorkingDates,
            setNonWorkingDates
        }),
        [
            dayTypes,
            updateDayType,
            addDayType,
            removeDayType,
            fetchDayTypes,
            onCheckDeleteDayType,
            nonWorkingDates,
            reorderDayTypes,
            loadNonWorkingDates
        ]
    );

    return (
        <DayTypesContext.Provider value={value}>
            {children}
        </DayTypesContext.Provider>
    );
};

// 5. Créer un Hook personnalisé pour utiliser le contexte facilement
export const useDayTypesContext = () => {
    const context = useContext(DayTypesContext);
    if (context === undefined) {
        throw new Error("useDayTypesContext must be used within a DayTypesProvider");
    }
    return context;
};