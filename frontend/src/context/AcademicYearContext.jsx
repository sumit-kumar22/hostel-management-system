import React, { createContext, useContext, useState } from 'react';
import { ACADEMIC_YEARS, DEFAULT_ACADEMIC_YEAR } from '../utils/constants';

const AcademicYearContext = createContext(null);

export function AcademicYearProvider({ children }) {
  const [academicYear, setAcademicYear] = useState(DEFAULT_ACADEMIC_YEAR);

  return (
    <AcademicYearContext.Provider
      value={{
        academicYear,
        setAcademicYear,
        academicYears: ACADEMIC_YEARS,
      }}
    >
      {children}
    </AcademicYearContext.Provider>
  );
}

export function useAcademicYear() {
  const ctx = useContext(AcademicYearContext);
  if (!ctx) throw new Error('useAcademicYear must be used inside AcademicYearProvider');
  return ctx;
}
