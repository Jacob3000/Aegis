import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';

interface AuthWelcomeProps {
  onContinue: () => void;
  onSignIn: () => void;
}

export function AuthWelcome({ onContinue, onSignIn }: AuthWelcomeProps) {
  return (
    <div className="min-h-screen bg-[#fafafa] flex flex-col font-sans text-zinc-900 selection:bg-zinc-200">
      <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-12">
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl w-full text-center space-y-12"
        >
          {/* Logo */}
          <div className="w-16 h-16 bg-zinc-900 text-white rounded-2xl flex items-center justify-center mx-auto shadow-sm">
            <span className="font-bold text-2xl tracking-tight">A</span>
          </div>
          
          {/* Hero */}
          <div className="space-y-6">
            <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-zinc-900">
              AEGIS
            </h1>
            <p className="text-xl md:text-2xl text-zinc-600 font-medium max-w-xl mx-auto leading-snug">
              Engineering intelligence for better lifecycle decisions.
            </p>
            <p className="text-zinc-500 max-w-md mx-auto">
              Make better lifecycle decisions under uncertainty.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col items-center space-y-4 pt-8">
            <button 
              onClick={onContinue}
              className="px-8 py-3.5 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800 transition-colors flex items-center shadow-md w-full sm:w-auto justify-center"
            >
              Continue
              <ArrowRight className="w-4 h-4 ml-2" />
            </button>
            <button 
              onClick={onSignIn}
              className="px-8 py-3.5 text-zinc-600 font-medium hover:text-zinc-900 transition-colors w-full sm:w-auto justify-center"
            >
              Sign in
            </button>
          </div>
        </motion.div>
      </div>
      
      {/* Footer */}
      <div className="py-8 text-center text-xs font-medium text-zinc-400">
        Aegis Engineering Intelligence System
      </div>
    </div>
  );
}
