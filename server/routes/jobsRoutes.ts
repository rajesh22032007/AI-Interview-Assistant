import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.js';
import { fetchJobListings } from '../jobListings.js';

export const jobsRouter = Router();

jobsRouter.get('/', requireAuth, requireRole('SEEKER'), async (req, res, next) => {
  try {
    const readText = (key: string, maxLength: number): string | null => {
      const value = req.query[key];
      if (value === undefined) return '';
      return typeof value === 'string' && value.length <= maxLength ? value : null;
    };

    const role = readText('role', 100);
    const location = readText('location', 100);
    const skills = readText('skills', 500);
    const search = readText('search', 120);
    const pageValue = req.query.page;
    const pageText = pageValue === undefined ? '1' : typeof pageValue === 'string' ? pageValue : '';
    const page = /^\d{1,4}$/.test(pageText) ? Number(pageText) : 0;
    const refreshValue = req.query.refresh;
    const forceRefresh = refreshValue === '1';
    const listingTypeValue = req.query.listingType;
    const listingTypeText =
      listingTypeValue === undefined ? 'job' : typeof listingTypeValue === 'string' ? listingTypeValue : '';
    const listingType = listingTypeText === 'internship' ? 'internship' : 'job';

    if (
      role === null ||
      location === null ||
      skills === null ||
      search === null ||
      page < 1 ||
      (listingTypeText !== 'job' && listingTypeText !== 'internship') ||
      (refreshValue !== undefined && refreshValue !== '0' && refreshValue !== '1')
    ) {
      res.status(400).json({ error: 'Job search preferences or page number are invalid.' });
      return;
    }

    const listings = await fetchJobListings(
      { role, location, skills },
      { search, page, forceRefresh, listingType }
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(listings);
  } catch (error) {
    next(error);
  }
});
