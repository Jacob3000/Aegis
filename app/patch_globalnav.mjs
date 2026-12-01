import fs from 'fs';
let code = fs.readFileSync('src/components/GlobalNav.tsx', 'utf8');

code = code.replace(/import \{ FlaskConical, Beaker \} from 'lucide-react';/g, "");
code = code.replace(/import \{ FlaskConical, AuthState, UserProfile \} from '\.\.\/types';/g, "import { AuthState, UserProfile } from '../types';");
code = code.replace(/import \{ FlaskConical,   Inbox,/g, "import { FlaskConical, Beaker, Inbox,");

fs.writeFileSync('src/components/GlobalNav.tsx', code);
