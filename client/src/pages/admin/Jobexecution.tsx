// src/pages/admin/Jobexecution.tsx
// Tareas programadas: listado único con detalle (configuración en caliente, ejecución manual, ejecuciones y cambios) y alta de tareas nuevas.
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';

import ScheduledJobCreateDialog, { AVAILABLE_QUERY_KEY } from '@/components/admin/ScheduledJobCreateDialog';
import ScheduledJobsCatalogTab from '@/components/admin/ScheduledJobsCatalogTab';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ScheduledJobsAPI } from '@/lib/api';

const JobExecution: React.FC = () => {
  const [creating, setCreating] = useState(false);
  const { data } = useQuery({ queryKey: AVAILABLE_QUERY_KEY, queryFn: () => ScheduledJobsAPI.getAvailable() });
  const pending = data?.status === 'success' ? data.data.length : 0;

  return (
    <div className="container mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Tareas Programadas"
        description="Horario, estado, ejecuciones y ejecución manual de las tareas automáticas del sistema."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="mr-1 h-4 w-4" /> Nueva tarea{pending > 0 ? ` (${pending})` : ''}
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <ScheduledJobsCatalogTab />
        </CardContent>
      </Card>
      <ScheduledJobCreateDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
};

export default JobExecution;
