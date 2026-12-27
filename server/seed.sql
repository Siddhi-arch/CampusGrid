INSERT INTO resources(name,category,location,capacity) VALUES
('Robotics Lab','Laboratory','Engineering · E204',32),
('Orion Hall','Seminar hall','Main block · M101',180),
('North Court','Sports','Athletics centre',10),
('Design Studio','Meeting room','Arts · A302',12),
('Cinema Camera','Equipment','Media desk · B12',1),
('Networks Lab','Laboratory','Engineering · E301',40),
('Maple Room','Meeting room','Library · L206',8),
('Badminton Court','Sports','Indoor arena',4),
('Laser Projector','Equipment','Media desk · B10',1)
ON CONFLICT DO NOTHING;
