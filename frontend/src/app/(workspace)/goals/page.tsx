import { Goals } from '@/features/goals/goals'

export default async function Page({ searchParams }: PageProps<'/goals'>) {
  return <Goals startNew={(await searchParams).new === '1'} />
}
