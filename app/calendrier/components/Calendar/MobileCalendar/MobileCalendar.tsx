/**
- @fileoverview Composant principal de la grille calendrier mobile & tablette
- 
- Point d'entrée de la vue mobile/tablette avec gestion des rendez-vous,
- navigation par swipe, notifications et formulaire d'ajout.
- 
- @author Gandara Solutions
- @version 2.1.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Bell, MoreHorizontal, LogOut, X } from 'lucide-react';

// Types
import { Appointment, AppointmentDisplayConfig, AppointmentDisplayConfigByType, Equipe, Item, User } from '../../../types/index';
import { HALF_DAY_INTERVALS } from '../../../utils/constants';
import type { Notification } from '../../../types';
import { AppointmentForm } from '@/app/calendrier/components';

// Composants
import { NotificationsPanel, EmployeeSelector, MobileCalendarGrid, AppointmentList } from '@/app/calendrier/index';
import SearchOverlay from '../../modals/SearchOverlay';
import { endOfDay, endOfMonth, endOfWeek, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { useAuth } from '@/app/calendrier/hooks/utils/AuthContext';

// ===== TYPES =====

export interface MobileCalendarState {
  selectedDate: Date;
  setSelectedDate: (date: Date) => void;
  showAppointmentForm: boolean;
  setShowAppointmentForm: (show: boolean) => void;
  selectedItem: Item | null;
  setSelectedItem: (item: Item | null) => void;
  notifications: Notification[];
  unreadCount: number;
  markAsRead: (ids: string[]) => void | Promise<void>;
  logout: () => void;
  handleOpenAddAppointment: () => void;
  searchOverlayItems: (query: string) => Promise<any>;
  handleSelectItem: (item: Item) => void;
  handleSaveAppointment: (appointment: Appointment, item: Item, includeAllNonWorkingDays: boolean) => Promise<{ success: boolean }>;
  onLoadAppointmentsInRange: (startDate: number, endDate: number, employeeIds?: number[]) => Promise<boolean>;
  onAddAppointment?: (appointment: Appointment, item: Item, includeAllNonWorkingDays: boolean, type: 'create' | 'update') => Promise<{success: boolean}>;
}

interface MobileCalendarGridProps {
  employees: User[];
  teams: Record<number, Equipe>;
  appointments: Appointment[];
  user: User;
  items: Item[];
  nonWorkingDates: Record<string, {Id: number; TypeJourCode: string }>;
  mobileAppointmentDisplay: AppointmentDisplayConfig;
  mobileAppointmentDisplays: AppointmentDisplayConfigByType;
  mobileState: MobileCalendarState;
}

// ===== COMPOSANT PRINCIPAL =====

export const MobileCalendar: React.FC<MobileCalendarGridProps> = ({ 
  employees, 
  teams,
  appointments, 
  user,
  items, 
  nonWorkingDates,
  mobileAppointmentDisplay,
  mobileAppointmentDisplays,
  mobileState
}) => {
  const { hasPermission } = useAuth();

  const {
    setSelectedItem, setShowAppointmentForm,
    selectedDate, setSelectedDate, notifications, selectedItem, showAppointmentForm,
    unreadCount, markAsRead, logout, handleOpenAddAppointment, searchOverlayItems,
    handleSelectItem, handleSaveAppointment,
    onLoadAppointmentsInRange,
    onAddAppointment, 
  } = mobileState;

  const [showLogout, setShowLogout] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<User | null>(user || null);
  const [selectedDayAppointments, setSelectedDayAppointments] = useState<Appointment[]>([]);
  const [isLoadingAppointments, setIsLoadingAppointments] = useState(false);


  const monthDisplay = useRef(selectedDate.getMonth());
  const yearDisplay = useRef(selectedDate.getFullYear());
  const selectedEmployeeRef = useRef<User | null>(selectedEmployee);

  const handleCloseMenus = () => {
    setShowLogout(false);
    setShowNotifications(false);
  };

  useEffect(() => {
    if (selectedEmployee || employees.length === 0) return;

    const defaultEmployee = employees[0]

    if (defaultEmployee) {
      setSelectedEmployee(defaultEmployee);
    }
  }, [employees, selectedEmployee, user.IdPersonnel, hasPermission]);

  useEffect(() => {
    if (!onLoadAppointmentsInRange || !selectedEmployee) return;
    if (
      selectedEmployeeRef.current === selectedEmployee &&
      monthDisplay.current === selectedDate.getMonth() &&
      yearDisplay.current === selectedDate.getFullYear()
    ) {
      return; 
    }
    setIsLoadingAppointments(true);
    selectedEmployeeRef.current = selectedEmployee;
    monthDisplay.current = selectedDate.getMonth();
    yearDisplay.current = selectedDate.getFullYear();

    const rangeStart = startOfWeek(startOfMonth(selectedDate), { weekStartsOn: 1 }).getTime();
    const rangeEnd = endOfWeek(endOfMonth(selectedDate), { weekStartsOn: 1 }).getTime();

    void onLoadAppointmentsInRange(rangeStart, rangeEnd, [selectedEmployee.IdPersonnel]).finally(() => {
      setIsLoadingAppointments(false);
    });
  }, [onLoadAppointmentsInRange, selectedDate, selectedEmployee]);
  
  const visibleEmployees = useMemo(() => {
    const baseEmployees = employees 
    
    return baseEmployees.filter(emp => {
      if (emp.Actif !== false) {
        return true;
      }
      const hasMonthlyAppointments = appointments.some(app => 
        Number(app.IdEmploye) === Number(emp.IdPersonnel)
      );
      return hasMonthlyAppointments;
    });
  }, [employees, user.IdPersonnel, appointments, hasPermission]);

  useEffect(() => {
    const selectedDayStart = startOfDay(selectedDate).getTime();
    const selectedDayEnd = endOfDay(selectedDate).getTime();
    
    const filtered = appointments.filter(app => 
      app.DebutPlanningEvenement <= selectedDayEnd && app.FinPlanningEvenement > selectedDayStart
    );
    
    setSelectedDayAppointments(filtered);
  }, [appointments, selectedDate]);

  const createEmptyAppointment = useCallback((id?: number): Appointment => {
    const employee = selectedEmployee;
    if (!employee) throw new Error('No employee available for appointment creation');
    const start = new Date(selectedDate).setHours(8, 0, 0, 0);
    return {
      IdPlanningEvenement: id ?? -1,
      AnnotationPlanningEvenement: '',
      DebutPlanningEvenement: start,
      FinPlanningEvenement: new Date(selectedDate).setHours(17, 0, 0, 0),
      IdEmploye: employee.IdPersonnel,
      IdPlanningRessource: 0,
      PlanningEvenementPriorite: 0,
      isLocked: false,
      Etat: {
        IdPlanningEtat: 0,
        IdTypeDocument: 0,
        EstVerrouillePlanningEtat: false,
        EstHachurePlanningEtat: false,
        LibellePlanningEtat: '',
        CouleurFondPlanningEtat: '#3953aaff',
        CouleurBordurePlanningEtat: '#2c4086',
        CouleurTextePlanningEtat: '#ffffff',
        Image: null,
      },
    };
  }, [selectedEmployee, selectedDate]);
  
  const createEmptyItem = useCallback(() => selectedItem || ({
    IdPlanningRessource: 0,
    Type: 'Chantier',
    LibellePlanningRessource: '',
    CouleurFondPlanningRessource: '#3953aaff',
    CouleurBordurePlanningRessource: '#2c4086',
    CouleurTextePlanningRessource: '#ffffff',
    CodePlanningRessource: '',
  } as Item), [selectedItem]);

  // ----- RENDU -----
  return (
    <div 
      className="h-full w-full flex justify-center p-0"
      onClick={handleCloseMenus}
      style={{ backgroundColor: 'var(--bg-secondary)' }}
    >
      <div 
        className="w-full h-full overflow-hidden relative flex flex-col"
        style={{
          backgroundColor: 'var(--bg-secondary)',
        }}
      >
        
        {/* Header */}
        <header 
          className="pt-6 md:pt-8 px-6 sm:px-6 md:px-8 pb-2 flex items-center justify-between z-10 relative w-full max-w-4xl mx-auto"
          style={{ backgroundColor: 'var(--bg-secondary)' }}
        >
          {/* User Menu */}
          <div className="relative">
            <button 
              onClick={(e) => {
                e.stopPropagation();
                setShowLogout(!showLogout);
                setShowNotifications(false);
              }}
              className="flex items-center gap-2.5 rounded-full pr-3 pl-1 py-1 transition-colors"
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <div 
                className="relative w-8 h-8 md:w-9 md:h-9 rounded-full overflow-hidden"
                style={{ borderWidth: '1px', borderColor: 'var(--border-light)' }}
              >
                <img
                  src={user.Image || `https://placehold.co/32x32/cccccc/333333?text=${user.Nom.charAt(0)}`}
                  alt="Avatar"
                  className="w-full h-full object-cover"
                />
              </div>
            </button>
            
            {showLogout && (
              <div 
                className="absolute top-full left-0 mt-2 rounded-xl py-1 w-44 overflow-hidden animate-in fade-in zoom-in-95 duration-200 z-50" 
                onClick={(e) => e.stopPropagation()}
                style={{
                  backgroundColor: 'var(--bg-card)',
                  boxShadow: 'var(--shadow-lg)',
                  borderWidth: '1px',
                  borderColor: 'var(--border-light)'
                }}
              >
                <button 
                  onClick={() => logout()}
                  className="w-full text-left px-4 py-2.5 text-sm flex items-center transition-colors"
                  style={{ color: 'var(--color-error)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--color-error-light)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <LogOut size={15} className="mr-2" />
                  Se déconnecter
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Scrollable Content Area */}
        <main 
          className="flex-1 overflow-y-auto no-scrollbar w-full"
          style={{ backgroundColor: 'var(--bg-secondary)' }}
        >
          <div className="w-full max-w-4xl mx-auto md:px-2">
            {(hasPermission(214, 22) || hasPermission(214, 23)) && employees.length > 0 && (
              <EmployeeSelector 
                employees={visibleEmployees}
                teams={teams}
                selectedEmployee={selectedEmployee}
                onSelect={setSelectedEmployee}
              />
            )}

            {/* Calendar */}
            <MobileCalendarGrid 
              currentDate={selectedDate}
              selectedDate={selectedDate}
              appointments={appointments}
              onDateSelect={setSelectedDate}
              isLoading={isLoadingAppointments}
            />

            {/* Appointments Detail */}
            <AppointmentList 
              appointments={selectedDayAppointments}
              selectedDate={selectedDate}
              items={items}
              employees={employees}
              displayConfig={mobileAppointmentDisplay}
              displayConfigs={mobileAppointmentDisplays}
            />
          </div>
        </main>

        {/* Modal de recherche d'événement */}
        {/* {(hasPermission(214, 22) || hasPermission(214, 23)) && showSearchModal && (
          <SearchOverlay
            isOpen={showSearchModal}
            onClose={() => {
              setShowSearchModal(false);
            }}
            onSearch={searchOverlayItems}
            placeholder="Rechercher un chantier, paie, congé..."
            emptyStateConfig={{
              noInput: {
                icon: (
                  <svg className="w-16 h-16 mx-auto mb-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m21 21-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                ),
                title: "Rechercher un événement",
                description: "Tapez pour rechercher un chantier, paie ou congé"
              },
              noResults: {
                icon: (
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="w-16 h-16 mx-auto mb-4 text-gray-400" viewBox="0 0 16 16">
                    <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16"/>
                    <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708"/>
                  </svg>
                ),
                title: "Aucun résultat",
                description: "Aucun événement ne correspond à votre recherche"
              }
            }}
            renderItem={(item) => {
              const itemData = item as any as Item;
              const isChantier = itemData.Type === 'Chantier';
              const chantierData = isChantier ? itemData as any : null;
              
              return (
                <div className="flex-1 py-3 px-2">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-4 h-4 rounded-full flex-shrink-0" 
                      style={{ backgroundColor: itemData.CouleurFondPlanningRessource }}
                    />
                    <div className="flex-1">
                      <p 
                        className="font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {itemData.LibellePlanningRessource}
                      </p>
                      {isChantier && (chantierData?.code || chantierData?.identifiant) && (
                        <p 
                          className="text-xs"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {[chantierData.code, chantierData.identifiant].filter(Boolean).join(' - ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            }}
            onItemAction={(item) => handleSelectItem(item as any as Item)}
            actionLabel="+"
            enableDragDetection={false}
            maxWidth="md"
          />
        )} */}

        {/* Modal d'ajout de rendez-vous */}
        {/* {(hasPermission(214, 22) || hasPermission(214, 23)) && showAppointmentForm && (
          <div 
            className="fixed inset-0 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-0 md:p-6 animate-in fade-in duration-200"
            style={{ backgroundColor: 'var(--bg-overlay)' }}
            onClick={() => {
              setShowAppointmentForm(false);
              setSelectedItem(null);
            }}
          >
            <div 
              className="rounded-t-[2.5rem] md:rounded-3xl w-full md:max-w-2xl max-h-[85vh] md:max-h-[90vh] overflow-hidden flex flex-col animate-in slide-in-from-bottom-4 md:slide-in-from-bottom-0 duration-300"
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'var(--bg-card)',
                boxShadow: 'var(--shadow-2xl)'
              }}
            >
              <div 
                className="flex items-center justify-between px-6 py-4 sticky top-0 z-10"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderBottom: '1px solid var(--border-light)'
                }}
              >
                <h2 
                  className="text-xl font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Nouveau rendez-vous
                </h2>
                <button 
                  onClick={() => {
                    setShowAppointmentForm(false);
                    setSelectedItem(null);
                  }}
                  className="w-10 h-10 rounded-full transition-colors flex items-center justify-center"
                  style={{ backgroundColor: 'var(--bg-secondary)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--bg-secondary)';
                  }}
                >
                  <X size={20} style={{ color: 'var(--text-secondary)' }} />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6">
                <AppointmentForm
                  appointments={appointments}
                  appointment={createEmptyAppointment(0)}
                  item={createEmptyItem()}
                  employees={visibleEmployees}
                  HALF_DAY_INTERVALS={HALF_DAY_INTERVALS}
                  isFullDay={true}
                  nonWorkingDates={nonWorkingDates}
                  isReducedVersion={false}
                  isMobile={true}
                  onSave={handleSaveAppointment}
                  onClose={() => {
                    setShowAppointmentForm(false);
                    setSelectedItem(null);
                  }}
                  handleOpenImageModal={() => {}}
                  handleAddManualRessource={async (_dimension) => ({ success: true })}
                  handleEditRessource={async (_dimension) => ({ success: true })}
                />
              </div>
            </div>
          </div>
        )} */}

      </div>
    </div>
  );
};

export default MobileCalendar;