import { commentRepository } from '../repositories/commentRepository.js';
import { listingRepository } from '../repositories/listingRepository.js';
import { AuthorizationError, NotFoundError, ValidationError } from '../utils/AppError.js';
import { mapListingComment } from '../utils/mappers.js';

const MAX_BODY = 2000;
const MAX_NAME = 100;

function normalizeBody(raw) {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function normalizeGuestName(raw) {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME);
}

export const commentService = {
  async list(listingId, query = {}) {
    const listing = await listingRepository.findById(listingId);
    if (!listing) throw new NotFoundError('Listing not found');

    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const page = Math.max(Number(query.page) || 1, 1);
    const offset = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      commentRepository.findByListing(listingId, { limit, offset }),
      commentRepository.countByListing(listingId),
    ]);

    return {
      comments: rows.map(mapListingComment),
      total,
      page,
      limit,
    };
  },

  async create(listingId, user, body) {
    const listing = await listingRepository.findById(listingId);
    if (!listing) throw new NotFoundError('Listing not found');

    const text = normalizeBody(body?.body);
    if (!text) throw new ValidationError('Comment cannot be empty');
    if (text.length > MAX_BODY) {
      throw new ValidationError(`Comment must be at most ${MAX_BODY} characters`);
    }

    if (user) {
      const comment = await commentRepository.create({
        listingId,
        authorId: user.id,
        body: text,
      });
      return mapListingComment(comment);
    }

    const guestName = normalizeGuestName(body?.guestName);
    const guestEmail = String(body?.guestEmail ?? '')
      .trim()
      .toLowerCase()
      .slice(0, 255);

    if (!guestName || guestName.length < 2) {
      throw new ValidationError('Please enter your name (at least 2 characters)');
    }
    if (!guestEmail) {
      throw new ValidationError('Please enter your email');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      throw new ValidationError('Please enter a valid email');
    }

    const comment = await commentRepository.create({
      listingId,
      guestName,
      guestEmail,
      body: text,
    });
    return mapListingComment(comment);
  },

  async remove(listingId, commentId, user) {
    if (!user || user.role !== 'ADMIN') {
      throw new AuthorizationError('Only admins can delete comments');
    }

    const comment = await commentRepository.findById(commentId);
    if (!comment || comment.listingId !== listingId) {
      throw new NotFoundError('Comment not found');
    }

    await commentRepository.delete(commentId);
  },
};
