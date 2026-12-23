export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    PROFILE: '/auth/profile',
    UPDATE_PROFILE: '/auth/profile',
  },
  DASHBOARD: {
    SUMMARY: '/dashboard/summary',
  },
  BRANCHES: {
    LIST: '/branches',
    CREATE: '/branches',
    UPDATE: (id) => `/branches/${id}`,
    DELETE: (id) => `/branches/${id}`,
  },
  USERS: {
    LIST: '/users',
    CREATE: '/users',
    UPDATE: (id) => `/users/${id}`,
    DELETE: (id) => `/users/${id}`,
  },
  SUPPLIERS: {
    LIST: '/suppliers',
    CREATE: '/suppliers',
    UPDATE: (id) => `/suppliers/${id}`,
    DELETE: (id) => `/suppliers/${id}`,
  },
  CATEGORIES: {
    LIST: '/categories',
  },
  ACCOUNTS: {
    LIST: '/accounts',
    UPDATE_INITIAL_BALANCE: (id) => `/accounts/${id}/initial-balance`,
  },
  TRANSACTIONS: {
    LIST: '/transactions',
    CREATE: '/transactions',
    UPDATE: (id) => `/transactions/${id}`,
    REQUEST_VOID: (id) => `/transactions/${id}/request-void`,
    APPROVE_VOID: (id) => `/transactions/${id}/approve-void`,
    REJECT_VOID: (id) => `/transactions/${id}/reject-void`,
    DELETE: (id) => `/transactions/${id}`,
  },
  SUPPLIER_PAYMENTS: {
    LIST: '/supplier-payments',
    CREATE: '/supplier-payments',
    PAY: (id) => `/supplier-payments/${id}/pay`,
    CANCEL: (id) => `/supplier-payments/${id}/cancel`,
    DELETE: (id) => `/supplier-payments/${id}`,
  },
  TRANSFERS: {
    LIST: '/transfers',
    CREATE: '/transfers',
    VOID: (id) => `/transfers/${id}/void`,
    DELETE: (id) => `/transfers/${id}`,
  },
  HEAD_OFFICE_TRANSFERS: {
    LIST: '/head-office-transfers',
    CREATE: '/head-office-transfers',
    VOID: (id) => `/head-office-transfers/${id}/void`,
    DELETE: (id) => `/head-office-transfers/${id}`,
  },
  CLOSINGS: {
    LIST: '/closings',
    PREVIEW: '/closings/preview',
    CREATE: '/closings',
    APPROVE: (id) => `/closings/${id}/approve`,
    REJECT: (id) => `/closings/${id}/reject`,
    DELETE: (id) => `/closings/${id}`,
  },
  REPORTS: {
    DAILY_IN: '/reports/daily-in',
    DAILY_OUT: '/reports/daily-out',
    BRANCH_RECAP: '/reports/branch-recap',
    PERIOD_RECAP: '/reports/period-recap',
  },
  AUDIT_LOGS: {
    LIST: '/audit-logs',
  },
};
