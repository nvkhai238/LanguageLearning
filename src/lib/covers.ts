/** Pictures in public/media/covers that stand for a topic. Chosen by hand from the word pictures. */
export const COVERS: Record<string, readonly string[]> = {
  Animals: ['eagle', 'penguin', 'deer', 'whale', 'peacock', 'hedgehog', 'flock', 'goat', 'wolf'],
  Business: ['shipping', 'retail', 'negotiate', 'commerce', 'delivery', 'launch', 'invest', 'cargo', 'merchandise'],
  Communication: ['debate', 'announcement', 'invitation', 'dialogue', 'interpreter', 'journalist', 'media'],
  Culture: ['artist', 'sculpture', 'pottery', 'ballet', 'jazz', 'carnival', 'studio', 'exhibition', 'heritage'],
  Education: ['graduate', 'lecture', 'seminar', 'tutor', 'workshop', 'literacy', 'scholar', 'module'],
  Emotions: ['laughter', 'calm', 'courage', 'proud', 'relief', 'enthusiasm', 'passion', 'trust', 'optimistic'],
  Environment: ['valley', 'greenhouse', 'recycle', 'coral', 'rainforest', 'harvest', 'flora', 'wildlife'],
  General: ['arch', 'carpet', 'bouquet', 'cherry', 'calculation', 'charcoal', 'boundary', 'athlete'],
  Health: ['fitness', 'nutrition', 'dental', 'medical', 'pharmacy', 'vaccine', 'rest'],
  History: ['medieval', 'archaeologist', 'tomb', 'emperor', 'excavate', 'ancestor', 'civilization'],
  Psychology: ['curiosity', 'motivation', 'concentrate', 'inspire', 'confidence', 'independent', 'distract'],
  Science: ['astronomer', 'laboratory', 'microscope', 'orbit', 'fossil', 'experiment', 'rocket', 'skeleton', 'lunar'],
  Society: ['community', 'election', 'council', 'democracy', 'marriage', 'charity', 'household', 'friendly'],
  Technology: ['robot', 'laptop', 'satellite', 'battery', 'engine', 'turbine', 'generator', 'microphone', 'electronic'],
  Travel: ['canoe', 'yacht', 'passport', 'port', 'trek', 'helicopter', 'explore', 'waterfront', 'trail'],
  Work: ['colleague', 'conference', 'designer', 'carpentry', 'architect', 'tailor', 'inspector'],
}

/** The same id always gets the same picture; without an id, the topic's first one. */
export function coverOf(topic: string, id = ''): string {
  const list = COVERS[topic] ?? COVERS.General!
  let sum = 0
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) >>> 0
  return list[sum % list.length]!
}
