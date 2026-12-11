package com.wxn.backend.fila.config;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import com.wxn.backend.fila.repositorio.AtendenteRepository;
import com.wxn.backend.fila.repositorio.ConversaRepository;

// Banco próprio para o cenário de demonstração não interferir nos outros testes.
@SpringBootTest(properties = {
		"wxn.dados-demo=true",
		"spring.datasource.url=jdbc:h2:mem:demo_db;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH"
})
class DadosDemonstracaoTest {

	@Autowired
	private AtendenteRepository atendentes;

	@Autowired
	private ConversaRepository conversas;

	@Test
	void criaAtendentesMasMantemFilaVaziaParaComecarDoZero() {
		assertEquals(3, atendentes.count());
		assertEquals(0, conversas.count());
	}
}
