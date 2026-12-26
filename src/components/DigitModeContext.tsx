"use client";

import React, { createContext, useContext, useState } from "react";

interface DigitModeContextValue {
  useBanglaDigits: boolean;
  toggleDigits: () => Promise<void>;
  setUseBanglaDigits: (val: boolean) => void;
}

const DigitModeContext = createContext<DigitModeContextValue>({
  useBanglaDigits: true,
  toggleDigits: async () => {},
  setUseBanglaDigits: () => {},
});

export function DigitModeProvider({
  classroomId,
  initialUseBanglaDigits,
  children,
}: {
  classroomId: string;
  initialUseBanglaDigits: boolean;
  children: React.ReactNode;
}) {
  const [useBanglaDigits, setUseBanglaDigits] = useState(initialUseBanglaDigits);

  const toggleDigits = async () => {
    const next = !useBanglaDigits;
    setUseBanglaDigits(next);
    try {
      await fetch(`/api/classrooms/${classroomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { useBanglaDigits: next } }),
      });
    } catch {
      // keep optimistic UI toggle even offline
    }
  };

  return (
    <DigitModeContext.Provider
      value={{ useBanglaDigits, toggleDigits, setUseBanglaDigits }}
    >
      {children}
    </DigitModeContext.Provider>
  );
}

export function useDigitMode() {
  return useContext(DigitModeContext);
}
