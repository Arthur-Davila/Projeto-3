ALTER TABLE conversa
	ADD COLUMN simulada BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE conversa c
SET simulada = TRUE
WHERE EXISTS (
	SELECT 1
	FROM mensagem m
	WHERE m.conversa_id = c.id
		AND m.whatsapp_message_id LIKE 'wamid.SIMULADO.%'
);
