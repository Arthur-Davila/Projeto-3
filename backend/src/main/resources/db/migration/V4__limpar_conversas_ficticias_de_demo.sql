UPDATE conversa
SET simulada = TRUE
WHERE cliente_id IN (
	SELECT id FROM cliente WHERE telefone IN (
		'5581999990000',
		'5581988887777',
		'5581977776666',
		'5581966665555'
	)
);
