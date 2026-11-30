import type { SkillCategory } from '../types';

export interface SkillDefinition {
  id: string;
  name: string;
  category: SkillCategory;
  terms: string[];
  related?: string[];
}

export const SKILL_DICTIONARY: SkillDefinition[] = [
  { id: 'react', name: 'React', category: 'Development', terms: ['react', 'reactjs', 'react.js'] },
  { id: 'typescript', name: 'TypeScript', category: 'Development', terms: ['typescript'] },
  {
    id: 'javascript',
    name: 'JavaScript',
    category: 'Development',
    terms: ['javascript', 'ecmascript'],
    related: ['typescript'],
  },
  {
    id: 'html-css',
    name: 'HTML & CSS',
    category: 'Development',
    terms: ['html', 'css', 'html5', 'css3', 'tailwind', 'sass'],
  },
  { id: 'python', name: 'Python', category: 'Development', terms: ['python'] },
  { id: 'java', name: 'Java', category: 'Development', terms: ['java', 'spring boot'] },
  { id: 'csharp', name: 'C#', category: 'Development', terms: ['c#', 'csharp', '.net'] },
  { id: 'cpp', name: 'C++', category: 'Development', terms: ['c++', 'cpp'] },
  { id: 'node', name: 'Node.js', category: 'Development', terms: ['node.js', 'nodejs', 'node js'] },
  { id: 'next', name: 'Next.js', category: 'Development', terms: ['next.js', 'nextjs'] },
  { id: 'vue', name: 'Vue.js', category: 'Development', terms: ['vue', 'vue.js', 'vuejs'] },
  { id: 'angular', name: 'Angular', category: 'Development', terms: ['angular'] },
  {
    id: 'rest',
    name: 'REST APIs',
    category: 'Development',
    terms: ['rest', 'restful', 'rest api', 'rest apis'],
  },
  {
    id: 'graphql',
    name: 'GraphQL',
    category: 'Development',
    terms: ['graphql'],
    related: ['rest api', 'restful'],
  },
  {
    id: 'responsive',
    name: 'Responsive design',
    category: 'Development',
    terms: ['responsive', 'mobile-first', 'mobile first'],
  },
  {
    id: 'state',
    name: 'State management',
    category: 'Development',
    terms: ['state management', 'redux', 'zustand', 'recoil', 'context api'],
  },
  {
    id: 'testing',
    name: 'Automated testing',
    category: 'Development',
    terms: [
      'automated testing',
      'unit testing',
      'jest',
      'vitest',
      'cypress',
      'playwright',
      'mocha',
      'pytest',
      'junit',
      'rspec',
      'selenium',
    ],
    related: ['manual testing', 'quality assurance'],
  },
  {
    id: 'accessibility',
    name: 'Accessibility',
    category: 'Development',
    terms: ['accessibility', 'wcag', 'aria', 'a11y'],
    related: ['semantic html'],
  },
  {
    id: 'git',
    name: 'Git',
    category: 'Tools & workflow',
    terms: ['git', 'github', 'gitlab', 'bitbucket'],
  },
  {
    id: 'docker',
    name: 'Docker',
    category: 'Tools & workflow',
    terms: ['docker', 'containerization', 'containerisation'],
    related: ['podman'],
  },
  {
    id: 'cicd',
    name: 'CI/CD',
    category: 'Tools & workflow',
    terms: [
      'ci/cd',
      'cicd',
      'ci cd',
      'continuous integration',
      'continuous delivery',
      'github actions',
      'jenkins',
      'circleci',
      'gitlab ci',
      'azure devops',
    ],
  },
  { id: 'aws', name: 'AWS', category: 'Tools & workflow', terms: ['aws', 'amazon web services'] },
  { id: 'azure', name: 'Azure', category: 'Tools & workflow', terms: ['azure'] },
  { id: 'gcp', name: 'Google Cloud', category: 'Tools & workflow', terms: ['gcp', 'google cloud'] },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    category: 'Tools & workflow',
    terms: ['kubernetes', 'k8s'],
    related: ['docker'],
  },
  { id: 'figma', name: 'Figma', category: 'Design', terms: ['figma'] },
  {
    id: 'ux',
    name: 'UX research',
    category: 'Design',
    terms: ['ux research', 'user research', 'usability testing'],
  },
  {
    id: 'design-systems',
    name: 'Design systems',
    category: 'Design',
    terms: ['design system', 'design systems'],
  },
  {
    id: 'prototyping',
    name: 'Prototyping',
    category: 'Design',
    terms: ['prototyping', 'prototype', 'wireframing'],
  },
  {
    id: 'sql',
    name: 'SQL',
    category: 'Data',
    terms: [
      'sql',
      'postgresql',
      'postgres',
      'psql',
      'mysql',
      'sqlite',
      't-sql',
      'pl/sql',
      'oracle',
      'sql server',
    ],
  },
  { id: 'excel', name: 'Excel', category: 'Data', terms: ['excel', 'spreadsheets'] },
  { id: 'tableau', name: 'Tableau', category: 'Data', terms: ['tableau'], related: ['power bi'] },
  {
    id: 'powerbi',
    name: 'Power BI',
    category: 'Data',
    terms: ['power bi', 'powerbi'],
    related: ['tableau'],
  },
  { id: 'pandas', name: 'Pandas', category: 'Data', terms: ['pandas'] },
  {
    id: 'ml',
    name: 'Machine learning',
    category: 'Data',
    terms: ['machine learning', 'scikit-learn', 'tensorflow', 'pytorch'],
  },
  {
    id: 'analytics',
    name: 'Data analysis',
    category: 'Data',
    terms: ['data analysis', 'data analytics', 'statistical analysis'],
  },
  { id: 'agile', name: 'Agile', category: 'Professional', terms: ['agile', 'scrum', 'kanban'] },
  {
    id: 'communication',
    name: 'Communication',
    category: 'Professional',
    terms: ['communication', 'stakeholder', 'presentations'],
  },
  {
    id: 'leadership',
    name: 'Leadership',
    category: 'Professional',
    terms: ['leadership', 'team lead', 'mentoring', 'mentorship'],
  },
  {
    id: 'project-management',
    name: 'Project management',
    category: 'Professional',
    terms: ['project management', 'project planning', 'pmp'],
  },
  {
    id: 'marketing',
    name: 'Digital marketing',
    category: 'Professional',
    terms: ['digital marketing', 'content marketing', 'campaign management'],
  },
  {
    id: 'seo',
    name: 'SEO',
    category: 'Professional',
    terms: ['seo', 'search engine optimization', 'search engine optimisation'],
  },
  { id: 'crm', name: 'CRM', category: 'Professional', terms: ['crm', 'salesforce', 'hubspot'] },
  { id: 'go', name: 'Go', category: 'Development', terms: ['golang', 'go lang'] },
  { id: 'ruby', name: 'Ruby', category: 'Development', terms: ['ruby', 'ruby on rails'] },
  { id: 'php', name: 'PHP', category: 'Development', terms: ['php', 'laravel', 'symfony'] },
  { id: 'kotlin', name: 'Kotlin', category: 'Development', terms: ['kotlin'] },
  { id: 'swift', name: 'Swift', category: 'Development', terms: ['swift', 'swiftui'] },
  { id: 'rust', name: 'Rust', category: 'Development', terms: ['rust'] },
  { id: 'scala', name: 'Scala', category: 'Development', terms: ['scala'] },
  { id: 'express', name: 'Express', category: 'Development', terms: ['express.js', 'express js'] },
  {
    id: 'nestjs',
    name: 'NestJS',
    category: 'Development',
    terms: ['nestjs', 'nest.js'],
  },
  {
    id: 'django',
    name: 'Django',
    category: 'Development',
    terms: ['django'],
    related: ['flask', 'fastapi'],
  },
  { id: 'flask', name: 'Flask', category: 'Development', terms: ['flask'] },
  { id: 'fastapi', name: 'FastAPI', category: 'Development', terms: ['fastapi'] },
  {
    id: 'microservices',
    name: 'Microservices',
    category: 'Development',
    terms: ['microservices', 'microservices architecture', 'event-driven architecture'],
  },
  {
    id: 'grpc',
    name: 'gRPC',
    category: 'Development',
    terms: ['grpc'],
    related: ['rest', 'restful'],
  },
  { id: 'mongodb', name: 'MongoDB', category: 'Data', terms: ['mongodb', 'mongo db'] },
  { id: 'redis', name: 'Redis', category: 'Tools & workflow', terms: ['redis'] },
  {
    id: 'terraform',
    name: 'Terraform',
    category: 'Tools & workflow',
    terms: ['terraform', 'infrastructure as code'],
    related: ['ansible', 'pulumi'],
  },
  { id: 'ansible', name: 'Ansible', category: 'Tools & workflow', terms: ['ansible'] },
  { id: 'linux', name: 'Linux', category: 'Tools & workflow', terms: ['linux', 'unix', 'bash'] },
  {
    id: 'kafka',
    name: 'Kafka',
    category: 'Tools & workflow',
    terms: ['kafka', 'apache kafka'],
    related: ['rabbitmq', 'pub/sub'],
  },
  { id: 'rabbitmq', name: 'RabbitMQ', category: 'Tools & workflow', terms: ['rabbitmq'] },
  {
    id: 'serverless',
    name: 'Serverless',
    category: 'Development',
    terms: ['serverless', 'lambda', 'cloud functions', 'azure functions'],
  },
  { id: 'numpy', name: 'NumPy', category: 'Data', terms: ['numpy'], related: ['pandas'] },
  {
    id: 'spark',
    name: 'Spark',
    category: 'Data',
    terms: ['spark', 'apache spark', 'pyspark'],
  },
  {
    id: 'airflow',
    name: 'Airflow',
    category: 'Data',
    terms: ['airflow', 'apache airflow'],
  },
  { id: 'dbt', name: 'dbt', category: 'Data', terms: ['dbt'] },
  { id: 'snowflake', name: 'Snowflake', category: 'Data', terms: ['snowflake'] },
  { id: 'bigquery', name: 'BigQuery', category: 'Data', terms: ['bigquery', 'big query'] },
  {
    id: 'looker',
    name: 'Looker',
    category: 'Data',
    terms: ['looker'],
    related: ['tableau', 'power bi'],
  },
  { id: 'ga', name: 'Google Analytics', category: 'Data', terms: ['google analytics', 'ga4'] },
  { id: 'sketch', name: 'Sketch', category: 'Design', terms: ['sketch'] },
  {
    id: 'motion-design',
    name: 'Motion design',
    category: 'Design',
    terms: ['motion design', 'interaction design', 'micro-interactions'],
  },
  {
    id: 'information-architecture',
    name: 'Information architecture',
    category: 'Design',
    terms: ['information architecture', 'user flows', 'wireframes', 'wireframing'],
    related: ['prototyping'],
  },
  {
    id: 'visual-design',
    name: 'Visual design',
    category: 'Design',
    terms: ['visual design', 'branding', 'brand identity', 'typography'],
  },
  {
    id: 'photoshop',
    name: 'Photoshop & Illustrator',
    category: 'Design',
    terms: ['photoshop', 'illustrator', 'creative suite'],
  },
  {
    id: 'sem',
    name: 'SEM / paid search',
    category: 'Professional',
    terms: ['sem', 'ppc', 'paid search', 'google ads'],
  },
  {
    id: 'email-marketing',
    name: 'Email marketing',
    category: 'Professional',
    terms: ['email marketing', 'mailchimp', 'marketing automation'],
  },
  {
    id: 'social-media',
    name: 'Social media',
    category: 'Professional',
    terms: ['social media marketing', 'social media strategy', 'community management'],
  },
  {
    id: 'content-marketing',
    name: 'Content marketing',
    category: 'Professional',
    terms: ['content marketing', 'content strategy', 'copywriting'],
  },
  {
    id: 'cro',
    name: 'Conversion optimisation',
    category: 'Professional',
    terms: ['conversion rate optimization', 'conversion rate optimisation', 'cro', 'a/b testing'],
  },
  {
    id: 'b2b-sales',
    name: 'B2B sales',
    category: 'Professional',
    terms: ['b2b sales', 'outbound sales', 'inside sales', 'business to business'],
  },
  {
    id: 'account-management',
    name: 'Account management',
    category: 'Professional',
    terms: ['account management', 'account executive', 'client success'],
  },
  {
    id: 'lead-gen',
    name: 'Lead generation',
    category: 'Professional',
    terms: ['lead generation', 'lead gen', 'prospecting'],
  },
  {
    id: 'customer-success',
    name: 'Customer success',
    category: 'Professional',
    terms: ['customer success', 'customer retention', 'churn reduction'],
  },
  {
    id: 'negotiation',
    name: 'Negotiation',
    category: 'Professional',
    terms: ['negotiation', 'contract negotiation', 'deal closing'],
  },
  {
    id: 'financial-modeling',
    name: 'Financial modelling',
    category: 'Professional',
    terms: ['financial modeling', 'financial modelling', 'forecasting'],
  },
  {
    id: 'accounting',
    name: 'Accounting',
    category: 'Professional',
    terms: ['gaap', 'ifrs', 'accounting', 'quickbooks'],
  },
  {
    id: 'auditing',
    name: 'Auditing',
    category: 'Professional',
    terms: ['auditing', 'internal audit', 'sox compliance'],
  },
  {
    id: 'recruitment',
    name: 'Recruitment',
    category: 'Professional',
    terms: ['recruitment', 'talent acquisition', 'candidate sourcing'],
  },
  {
    id: 'hris',
    name: 'HRIS',
    category: 'Professional',
    terms: ['hris', 'workday', 'bamboohr'],
  },
  {
    id: 'performance-management',
    name: 'Performance management',
    category: 'Professional',
    terms: ['performance management', 'employee engagement'],
  },
  {
    id: 'operations',
    name: 'Operations',
    category: 'Professional',
    terms: ['operations management', 'process improvement', 'lean', 'six sigma'],
  },
  {
    id: 'supply-chain',
    name: 'Supply chain',
    category: 'Professional',
    terms: ['supply chain', 'procurement', 'logistics'],
  },
  {
    id: 'product-management',
    name: 'Product management',
    category: 'Professional',
    terms: ['product management', 'product roadmap', 'product strategy', 'backlog grooming'],
  },
  {
    id: 'budgeting',
    name: 'Budgeting',
    category: 'Professional',
    terms: ['budgeting', 'budget management', 'cost control'],
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TERM_PATTERN = (term: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(term)}(?![\\p{L}\\p{N}_])`, 'giu');

export function findTerm(text: string, terms: string[]): string | null {
  for (const term of terms) {
    if (TERM_PATTERN(term).test(text)) return term;
  }
  return null;
}

// Negation markers within ~45 characters before a term — "no Docker", "not familiar
// with Kubernetes", "without AWS". Heuristic by necessity; a full parse is out of scope.
const NEGATION_CONTEXT =
  /\b(?:no|not|never|without|lack(?:s|ing| of)?|unfamiliar|unacquainted|little|minimal|limited|zero)\b[^.!?\n\r]{0,45}$/i;

export function findConfirmedTerm(text: string, terms: string[]): string | null {
  for (const term of terms) {
    const regex = new RegExp(TERM_PATTERN(term).source, 'giu');
    for (const match of text.matchAll(regex)) {
      const index = match.index ?? 0;
      const before = text.slice(Math.max(0, index - 45), index);
      if (!NEGATION_CONTEXT.test(before)) return term;
    }
  }
  return null;
}

export function hasBasicQualifier(text: string, term: string): boolean {
  const escaped = escapeRegExp(term);
  return new RegExp(
    `(?:basic|beginner|introductory|learning|familiar(?:ity)? with|exposure to|some experience|basic understanding)\\s+(?:\\w+\\s+){0,2}${escaped}|${escaped}\\s*[(:—-]?\\s*(?:basic|beginner|introductory)`,
    'i',
  ).test(text);
}
