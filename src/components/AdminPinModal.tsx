/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Shield, Lock, AlertCircle, X, Check, ArrowRight } from 'lucide-react';
import { soundEffects } from '../utils/audioFeedback.ts';

interface AdminPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [pin, setPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const DEFAULT_PIN = '1234';

  const handleDigit = (digit: string) => {
    soundEffects.playKeyTap();
    setErrorMsg(null);
    if (pin.length < 4) {
      const nextPin = pin + digit;
      setPin(nextPin);
      if (nextPin.length === 4) {
        verifyPin(nextPin);
      }
    }
  };

  const handleBackspace = () => {
    soundEffects.playKeyTap();
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    soundEffects.playKeyTap();
    setErrorMsg(null);
    setPin('');
  };

  const verifyPin = (candidatePin: string) => {
    if (candidatePin === DEFAULT_PIN) {
      soundEffects.playSuccessBeep();
      onSuccess();
      onClose();
      setPin('');
      setErrorMsg(null);
    } else {
      soundEffects.playWarningBeep();
      setErrorMsg('PIN incorrecto. Inténtalo de nuevo (PIN predeterminado: 1234)');
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          title="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Icon */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3 shadow-lg shadow-amber-500/10">
            <Shield className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-black text-white tracking-tight">
            Acceso Administrador
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            Ingresa el PIN de seguridad para acceder a la mesa de control, arbitraje y cronometraje oficial.
          </p>
        </div>

        {/* PIN Indicators */}
        <div className="flex justify-center items-center gap-3 mb-4">
          {[0, 1, 2, 3].map((idx) => {
            const hasDigit = pin.length > idx;
            return (
              <div
                key={idx}
                className={`w-10 h-12 rounded-xl flex items-center justify-center font-mono-numbers text-xl font-bold transition-all ${
                  hasDigit
                    ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400/50 scale-105 shadow-md shadow-amber-500/20'
                    : 'bg-slate-950 border border-slate-700 text-slate-600'
                }`}
              >
                {hasDigit ? '•' : ''}
              </div>
            );
          })}
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="mb-4 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center flex items-center justify-center gap-1.5 animate-in shake duration-200">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Touch Keypad */}
        <div className="grid grid-cols-3 gap-2 bg-slate-950 p-3 rounded-2xl border border-slate-800 mb-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-lg rounded-xl flex items-center justify-center transition-all active:scale-95 cursor-pointer"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="h-12 bg-slate-800/50 hover:bg-slate-700 text-slate-400 text-xs font-bold rounded-xl flex items-center justify-center transition-all cursor-pointer"
          >
            Limpiar
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-lg rounded-xl flex items-center justify-center transition-all active:scale-95 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-12 bg-slate-800/50 hover:bg-slate-700 text-slate-400 text-xs font-bold rounded-xl flex items-center justify-center transition-all cursor-pointer"
          >
            ⌫
          </button>
        </div>

        {/* Quick hint & default PIN shortcut */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800">
          <span>PIN predeterminado: <strong>1234</strong></span>
          <button
            type="button"
            onClick={() => verifyPin(DEFAULT_PIN)}
            className="text-amber-400 hover:underline font-bold flex items-center gap-1"
          >
            <span>Usar PIN 1234</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
