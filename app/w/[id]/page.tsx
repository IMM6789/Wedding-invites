import { redirect } from 'next/navigation';

export default async function WeddingHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/w/${id}/guests`);
}
