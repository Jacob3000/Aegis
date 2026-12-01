import React from 'react';
import { motion } from 'motion/react';
import { Building2, ArrowRight } from 'lucide-react';
import { Organization } from '../types';

interface OrgContextScreenProps {
  onOrgSelected: (org: Organization) => void;
}

export function OrgContextScreen({ onOrgSelected }: OrgContextScreenProps) {
  // Mock organizations for the prototype
  const existingOrgs: Organization[] = [
    { id: 'org-001', name: 'Wind Farm Alpha', industry: 'Energy' },
    { id: 'org-002', name: 'Rail Network Beta', industry: 'Railway' }
  ];

  return (
    <div className="min-h-screen bg-[#fafafa] flex flex-col font-sans text-zinc-900 selection:bg-zinc-200">
      <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-12">
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="max-w-md w-full"
        >
          <div className="text-center mb-10">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 mb-2">
              Organization Context
            </h1>
            <p className="text-zinc-500 text-sm">
              Select or create an organization to establish your working context.
            </p>
          </div>

          <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm p-6 space-y-6">
            <div>
              <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-3">Your Organizations</h2>
              <div className="space-y-2">
                {existingOrgs.map(org => (
                  <button
                    key={org.id}
                    onClick={() => onOrgSelected(org)}
                    className="w-full flex items-center justify-between p-4 border border-zinc-200 rounded-xl hover:border-zinc-300 hover:bg-zinc-50 transition-all text-left group"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-zinc-100 rounded-lg flex items-center justify-center text-zinc-500 group-hover:text-zinc-900 group-hover:bg-zinc-200 transition-colors">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-medium text-zinc-900">{org.name}</div>
                        <div className="text-xs text-zinc-500">{org.industry}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-900 transition-colors" />
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-6 border-t border-zinc-100">
              <button className="w-full py-3 text-sm font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 rounded-lg transition-colors border border-dashed border-zinc-300">
                + Create new organization
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
