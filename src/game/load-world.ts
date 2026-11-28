import { mapIds, parseMap, type World } from '../../supabase/functions/_shared/world';

export async function loadWorld(): Promise<World> {
  const pairs = await Promise.all(mapIds.map(async (id) => {
    const response = await fetch(import.meta.env.BASE_URL + 'maps/' + id + '.tmj');
    if (!response.ok) throw new Error('Peta gagal dimuat.');
    return [id, parseMap(id, await response.json())] as const;
  }));
  return Object.fromEntries(pairs) as World;
}
