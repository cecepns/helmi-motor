import { useState, useEffect, useCallback } from 'react';
import { requestGet, getErrorMessage } from '@/utils/request';
import { useDebounce } from './useDebounce';

export function usePaginatedData(endpoint, initialFilters = {}) {
  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(initialFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const debouncedSearch = useDebounce(search, 350);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestGet(endpoint, {
        page,
        limit,
        search: debouncedSearch,
        ...filters,
      });
      setData(res.data || []);
      setPagination(res.pagination || { page, limit, total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, limit, debouncedSearch, filters]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const updateFilter = useCallback((key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSearchChange = useCallback((val) => {
    setPage(1);
    setSearch(val);
  }, []);

  const handleLimitChange = useCallback((newLimit) => {
    setPage(1);
    setLimit(Number(newLimit));
  }, []);

  return {
    data,
    pagination,
    page,
    setPage,
    limit,
    setLimit: handleLimitChange,
    search,
    setSearch: handleSearchChange,
    filters,
    setFilters,
    updateFilter,
    loading,
    error,
    refetch: fetchData,
  };
}
