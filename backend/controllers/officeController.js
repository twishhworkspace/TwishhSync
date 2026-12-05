const xss = require('xss');
const prisma = require('../db');

const COORD_REGEX = /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/;

const getOffices = async (req, res) => {
  try {
    const where = req.user.role === 'SUPER_ADMIN' && !req.user.companyId ? {} : { companyId: req.user.companyId };
    const offices = await prisma.office.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });
    res.json(offices);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch office nodes' });
  }
};

const addOffice = async (req, res) => {
  const { name, address, location, radius, startTime, endTime } = req.body || {};

  if (!name || !String(name).trim() || !address || !String(address).trim() || !location) {
    return res.status(400).json({ error: 'Office name, address, and GPS coordinates are required.' });
  }
  if (!COORD_REGEX.test(String(location).trim())) {
    return res.status(400).json({ error: 'Invalid coordinate format. Use: "latitude, longitude"' });
  }
  if (!req.user.companyId) {
    return res.status(400).json({ error: 'Company workspace context is required.' });
  }

  try {
    const parsedRadius = parseFloat(radius);
    const office = await prisma.office.create({
      data: {
        name: xss(String(name).trim()),
        address: xss(String(address).trim()),
        location: String(location).trim(),
        radius: !Number.isNaN(parsedRadius) && parsedRadius > 0 ? parsedRadius : 100,
        startTime: startTime || '08:00',
        endTime: endTime || '20:00',
        companyId: req.user.companyId
      }
    });
    res.status(201).json(office);
  } catch (err) {
    res.status(500).json({ error: 'Failed to register office node' });
  }
};

const deleteOffice = async (req, res) => {
  const { id } = req.params;
  try {
    const whereClause = req.user.role === 'SUPER_ADMIN' ? { id } : { id, companyId: req.user.companyId };
    const existing = await prisma.office.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Office node not found' });
    }
    await prisma.office.delete({ where: { id } });
    res.json({ message: 'Office node deconstructed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete office node' });
  }
};

const updateOffice = async (req, res) => {
  const { id } = req.params;
  const { name, address, location, radius, startTime, endTime } = req.body || {};

  if (location !== undefined && !COORD_REGEX.test(String(location).trim())) {
    return res.status(400).json({ error: 'Invalid coordinate format. Use: "latitude, longitude"' });
  }

  try {
    const whereClause = req.user.role === 'SUPER_ADMIN' ? { id } : { id, companyId: req.user.companyId };
    const existing = await prisma.office.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Office node not found' });
    }

    const parsedRadius = radius !== undefined ? parseFloat(radius) : undefined;
    const updated = await prisma.office.update({
      where: { id },
      data: {
        name: name ? xss(String(name).trim()) : undefined,
        address: address ? xss(String(address).trim()) : undefined,
        location: location ? String(location).trim() : undefined,
        radius: parsedRadius !== undefined && !Number.isNaN(parsedRadius) && parsedRadius > 0 ? parsedRadius : undefined,
        startTime: startTime || undefined,
        endTime: endTime || undefined
      }
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update office node' });
  }
};

module.exports = { getOffices, addOffice, deleteOffice, updateOffice };
