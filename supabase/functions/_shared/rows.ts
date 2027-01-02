// Supabase builders are PromiseLike; use a fresh ordered builder on each page.
export async function readAll<T>(makeQuery: (offset: number) => PromiseLike<{data:T[] | null; error:unknown}>): Promise<T[]> {
  const rows:T[]=[];
  for (;;) {
    const {data,error}=await makeQuery(rows.length);
    if(error) throw error;
    if(!data?.length) return rows;
    rows.push(...data);
  }
}
